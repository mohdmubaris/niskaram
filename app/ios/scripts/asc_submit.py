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

# 3b. release automatically once approved (clears any old scheduled date)
print("Release: automatically after approval (was", v["attributes"].get("releaseType"), v["attributes"].get("earliestReleaseDate"), ")")
change("PATCH", f"/v1/appStoreVersions/{vid}", {"data": {"type": "appStoreVersions", "id": vid,
       "attributes": {"releaseType": "AFTER_APPROVAL", "earliestReleaseDate": None}}})

# 3c. English listing text and screenshots from store-assets/
LISTING = "store-assets/listing"
locs = call("GET", f"/v1/appStoreVersions/{vid}/appStoreVersionLocalizations")["data"]
print("Listing languages:", ", ".join(l["attributes"]["locale"] for l in locs))
en = next((l for l in locs if l["attributes"]["locale"].startswith("en")), None)
if en and os.path.isdir(LISTING):
    attrs = {}
    for field, fn in (("description", "description.txt"), ("promotionalText", "promotional.txt")):
        fp = os.path.join(LISTING, fn)
        if os.path.exists(fp):
            attrs[field] = open(fp, encoding="utf-8").read().strip()
    if attrs:
        print("Updating", en["attributes"]["locale"], "listing:", ", ".join(attrs))
        change("PATCH", f"/v1/appStoreVersionLocalizations/{en['id']}",
               {"data": {"type": "appStoreVersionLocalizations", "id": en["id"], "attributes": attrs}})

SHOTS = {"APP_IPHONE_67": "store-assets/ios/iPhone-6.9in-1320x2868", "APP_IPAD_PRO_3GEN_129": "store-assets/ios/iPad-13in-2064x2752"}


def upload_shot(set_id, path):
    import hashlib
    data = open(path, "rb").read()
    r = call("POST", "/v1/appScreenshots", {"data": {"type": "appScreenshots",
             "attributes": {"fileName": os.path.basename(path), "fileSize": len(data)},
             "relationships": {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": set_id}}}}})["data"]
    for op in r["attributes"]["uploadOperations"]:
        chunk = data[op["offset"]:op["offset"] + op["length"]]
        req = urllib.request.Request(op["url"], data=chunk, method=op["method"],
                                     headers={h["name"]: h["value"] for h in op.get("requestHeaders", [])})
        urllib.request.urlopen(req).read()
    call("PATCH", f"/v1/appScreenshots/{r['id']}", {"data": {"type": "appScreenshots", "id": r["id"],
         "attributes": {"uploaded": True, "sourceFileChecksum": hashlib.md5(data).hexdigest()}}})
    return r["id"]


if en and os.environ.get("SCREENSHOTS", "1") == "1":
    sets = call("GET", f"/v1/appStoreVersionLocalizations/{en['id']}/appScreenshotSets")["data"]
    for st in sets:
        shots = call("GET", f"/v1/appScreenshotSets/{st['id']}/appScreenshots")["data"]
        print("Screenshot set", st["attributes"]["screenshotDisplayType"], ":", ", ".join(x["attributes"].get("fileName") or "?" for x in shots))
    for dtype, folder in SHOTS.items():
        files = sorted(f for f in os.listdir(folder) if f.endswith(".png")) if os.path.isdir(folder) else []
        if not files:
            continue
        is_ipad = "IPAD" in dtype
        cur = next((st for st in sets if st["attributes"]["screenshotDisplayType"] == dtype), None)
        if cur and [x["attributes"].get("fileName") for x in call("GET", f"/v1/appScreenshotSets/{cur['id']}/appScreenshots")["data"]] == files:
            print(f"  {dtype} already has these screenshots")
            continue
        # remove old screenshots of this device family so only the new set shows
        for st in sets:
            t = st["attributes"]["screenshotDisplayType"]
            if ("IPAD" in t) == is_ipad and t.startswith("APP_"):
                for x in call("GET", f"/v1/appScreenshotSets/{st['id']}/appScreenshots")["data"]:
                    print("  remove", t, x["attributes"].get("fileName"))
                    if not DRY:
                        call("DELETE", f"/v1/appScreenshots/{x['id']}")
        target = next((st for st in sets if st["attributes"]["screenshotDisplayType"] == dtype), None)
        if DRY:
            print(f"  (dry run) upload {len(files)} to {dtype}: {', '.join(files)}")
            continue
        if not target:
            target = call("POST", "/v1/appScreenshotSets", {"data": {"type": "appScreenshotSets",
                          "attributes": {"screenshotDisplayType": dtype},
                          "relationships": {"appStoreVersionLocalization": {"data": {"type": "appStoreVersionLocalizations", "id": en["id"]}}}}})["data"]
        ids = [upload_shot(target["id"], os.path.join(folder, f)) for f in files]
        call("PATCH", f"/v1/appScreenshotSets/{target['id']}/relationships/appScreenshots",
             {"data": [{"type": "appScreenshots", "id": i} for i in ids]})
        print(f"  uploaded {len(ids)} to {dtype}")
        for _ in range(30):
            states = [x["attributes"].get("assetDeliveryState", {}).get("state") for x in
                      call("GET", f"/v1/appScreenshotSets/{target['id']}/appScreenshots")["data"]]
            if all(st == "COMPLETE" for st in states):
                break
            if any(st == "FAILED" for st in states):
                raise SystemExit(f"::error::Apple could not process a {dtype} screenshot: {states}")
            time.sleep(10)
        print(f"  {dtype} screenshots processed: {states}")

# 3d. drop screenshots Apple failed to process (they block the submission)
if en:
    for st in call("GET", f"/v1/appStoreVersionLocalizations/{en['id']}/appScreenshotSets")["data"]:
        for x in call("GET", f"/v1/appScreenshotSets/{st['id']}/appScreenshots")["data"]:
            state = (x["attributes"].get("assetDeliveryState") or {}).get("state")
            if state != "COMPLETE":
                print("Screenshot", st["attributes"]["screenshotDisplayType"], x["attributes"].get("fileName"), "state:", state,
                      (x["attributes"].get("assetDeliveryState") or {}).get("errors"))
            if state == "FAILED":
                print("  removing failed screenshot")
                if not DRY:
                    call("DELETE", f"/v1/appScreenshots/{x['id']}")

# 4. review notes
notes_file = os.environ.get("NOTES_FILE", "")
if notes_file and os.path.exists(notes_file):
    ours = open(notes_file, encoding="utf-8").read().replace("{BUILD}", str(build_no)).strip()
    det = call("GET", f"/v1/appStoreVersions/{vid}/appStoreReviewDetail").get("data")
    if det:
        old = det["attributes"].get("notes") or ""
        if MARK in old:  # replace our earlier note, keep the rest
            old = old.split("---- earlier notes ----", 1)[1].strip() if "---- earlier notes ----" in old else ""
        notes = f"{MARK}\n{ours}"  # replace old notes: they described earlier builds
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
