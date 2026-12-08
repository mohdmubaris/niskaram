"""Attach an uploaded build to the App Store version in progress and send it to App Review.

Run by .github/workflows/ios-release.yml (target = submit-for-review) with the App Store Connect
API key from the repository secrets. Steps:
  1. find the app (bundle id app.niskaram) and the build (a given build number, or the newest)
  2. wait until Apple has finished processing the build
  3. attach it to the iOS version that is being prepared or was rejected
  4. put the review notes (store-assets/REVIEW-NOTES.txt) at the top of the App Review notes
  5. resubmit the open review submission, or create a new one, and submit it

Env: ASC_KEY_ID, ASC_ISSUER_ID, KEYFILE, BUILD (optional), NOTES_FILE, DRY_RUN ("1" = change nothing)
"""
import base64
import json
import os
import re
import textwrap
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

import jwt

API = "https://api.appstoreconnect.apple.com"
BUNDLE = "app.niskaram"
DRY = os.environ.get("DRY_RUN") == "1"
MARK = "[SalahMate resubmission]"


def write_key():
    """The .p8 text from the ASC_KEY_P8 secret, rebuilt as a clean PEM (line breaks may have been lost)."""
    raw = os.environ.get("ASC_KEY_P8", "").strip().strip('"').replace(chr(92) + "n", chr(10)).replace(chr(13), "")
    if not raw:
        return
    if "BEGIN" not in raw:
        try:
            dec = base64.b64decode(re.sub(r"\s", "", raw)).decode()
            if "BEGIN" in dec:
                raw = dec
        except Exception:
            pass
    body = re.sub(r"[^A-Za-z0-9+/=]", "", re.sub(r"-----(BEGIN|END)[^-]*-----", "", raw))
    with open(os.environ["KEYFILE"], "w") as f:
        f.write("-----BEGIN PRIVATE KEY-----\n" + "\n".join(textwrap.wrap(body, 64)) + "\n-----END PRIVATE KEY-----\n")


write_key()


def token():
    now = int(time.time())
    return jwt.encode({"iss": os.environ["ASC_ISSUER_ID"], "iat": now, "exp": now + 900, "aud": "appstoreconnect-v1"},
                      open(os.environ["KEYFILE"]).read(), algorithm="ES256",
                      headers={"kid": os.environ["ASC_KEY_ID"], "typ": "JWT"})


def call(method, path, body=None, params=None):
    url = API + path + ("?" + urllib.parse.urlencode(params) if params else "")
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method,
                                 headers={"Authorization": "Bearer " + token(), "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req) as r:
            raw = r.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        print(f"::error::{method} {path} → {e.code}: {e.read().decode()[:1500]}")
        raise SystemExit(1)


def change(method, path, body):
    if DRY:
        print(f"  (dry run) {method} {path} {json.dumps(body)[:300]}")
        return {}
    return call(method, path, body)


app = call("GET", "/v1/apps", params={"filter[bundleId]": BUNDLE})["data"]
if not app:
    raise SystemExit(f"::error::No app with bundle id {BUNDLE}")
app_id = app[0]["id"]
print("App", app_id, app[0]["attributes"].get("name"))

# 1–2. the build, once processed
want = os.environ.get("BUILD", "").strip()
params = {"filter[app]": app_id, "sort": "-uploadedDate", "limit": "1", "filter[preReleaseVersion.platform]": "IOS"}
if want:
    params["filter[version]"] = want
deadline = time.time() + 75 * 60
while True:
    builds = call("GET", "/v1/builds", params=params)["data"]
    if builds:
        b = builds[0]
        state = b["attributes"].get("processingState")
        print("Build", b["attributes"].get("version"), "processing:", state)
        if state == "VALID":
            break
        if state in ("FAILED", "INVALID"):
            raise SystemExit(f"::error::Build {b['attributes'].get('version')} is {state} in App Store Connect")
    else:
        print("Build", want or "(newest)", "not in App Store Connect yet")
    if time.time() > deadline:
        raise SystemExit("::error::The build is still processing after 75 minutes; run this again later")
    time.sleep(60)
build_id, build_no = b["id"], b["attributes"]["version"]
if b["attributes"].get("usesNonExemptEncryption") is None:
    print("Export compliance: no non-exempt encryption")
    change("PATCH", f"/v1/builds/{build_id}", {"data": {"type": "builds", "id": build_id, "attributes": {"usesNonExemptEncryption": False}}})

# 3. the version being prepared (or rejected)
versions = call("GET", f"/v1/apps/{app_id}/appStoreVersions", params={"filter[platform]": "IOS", "limit": "10"})["data"]
LIVE = {"READY_FOR_SALE", "READY_FOR_DISTRIBUTION", "REMOVED_FROM_SALE", "DEVELOPER_REMOVED_FROM_SALE", "REPLACED_WITH_NEW_VERSION"}
open_versions = [v for v in versions if (v["attributes"].get("appStoreState") or v["attributes"].get("appVersionState")) not in LIVE]
if not open_versions:
    raise SystemExit("::error::No iOS version in progress. Create the next version in App Store Connect first.")
v = open_versions[0]
vid = v["id"]
vstate = v["attributes"].get("appStoreState") or v["attributes"].get("appVersionState")
print("Version", v["attributes"].get("versionString"), "state:", vstate)
if vstate in ("WAITING_FOR_REVIEW", "IN_REVIEW"):
    print(f"Version is already {vstate}; nothing to submit.")
    raise SystemExit(0)
print(f"Attaching build {build_no}")
change("PATCH", f"/v1/appStoreVersions/{vid}/relationships/build", {"data": {"type": "builds", "id": build_id}})

# 4. review notes
notes_file = os.environ.get("NOTES_FILE", "")
if notes_file and os.path.exists(notes_file):
    ours = open(notes_file, encoding="utf-8").read().replace("{BUILD}", str(build_no)).strip()
    det = call("GET", f"/v1/appStoreVersions/{vid}/appStoreReviewDetail").get("data")
    if det:
        old = det["attributes"].get("notes") or ""
        if MARK in old:  # replace our earlier note, keep the rest
            old = old.split("---- earlier notes ----", 1)[1].strip() if "---- earlier notes ----" in old else ""
        notes = f"{MARK}\n{ours}" + (f"\n\n---- earlier notes ----\n{old}" if old else "")
        change("PATCH", f"/v1/appStoreReviewDetails/{det['id']}",
               {"data": {"type": "appStoreReviewDetails", "id": det["id"], "attributes": {"notes": notes[:3990]}}})
        print("Review notes updated")
    else:
        print("::warning::No App Review details on this version yet; notes not added")

# 5. submit
subs = call("GET", "/v1/reviewSubmissions",
            params={"filter[app]": app_id, "filter[platform]": "IOS", "filter[state]": "UNRESOLVED_ISSUES,READY_FOR_REVIEW", "include": "items"})
sub = subs["data"][0] if subs["data"] else None
if sub:
    sid = sub["id"]
    print("Open review submission", sid, sub["attributes"].get("state"))
    items = call("GET", f"/v1/reviewSubmissions/{sid}/items")["data"]
    for it in items:
        if it["attributes"].get("state") in ("REJECTED", "UNRESOLVED_ISSUES"):
            print("Marking item", it["id"], "as resolved")
            change("PATCH", f"/v1/reviewSubmissionItems/{it['id']}",
                   {"data": {"type": "reviewSubmissionItems", "id": it["id"], "attributes": {"resolved": True}}})
    if not items:
        change("POST", "/v1/reviewSubmissionItems", {"data": {"type": "reviewSubmissionItems", "relationships": {
            "reviewSubmission": {"data": {"type": "reviewSubmissions", "id": sid}},
            "appStoreVersion": {"data": {"type": "appStoreVersions", "id": vid}}}}})
else:
    print("Creating a review submission")
    created = change("POST", "/v1/reviewSubmissions", {"data": {"type": "reviewSubmissions", "attributes": {"platform": "IOS"},
                     "relationships": {"app": {"data": {"type": "apps", "id": app_id}}}}})
    sid = created.get("data", {}).get("id", "DRY")
    change("POST", "/v1/reviewSubmissionItems", {"data": {"type": "reviewSubmissionItems", "relationships": {
        "reviewSubmission": {"data": {"type": "reviewSubmissions", "id": sid}},
        "appStoreVersion": {"data": {"type": "appStoreVersions", "id": vid}}}}})
change("PATCH", f"/v1/reviewSubmissions/{sid}", {"data": {"type": "reviewSubmissions", "id": sid, "attributes": {"submitted": True}}})
print(("(dry run) would submit" if DRY else "Submitted") + f" version {v['attributes'].get('versionString')} with build {build_no} for App Review")
