# Adds the parts of the iPhone app that `npx cap sync` doesn't manage:
#  - GoogleService-Info.plist (Firebase: Google sign-in + push)
#  - App.entitlements (App Group shared with the extensions; Family Controls for Screen Time)
#  - ScreenTimePlugin.swift + Shared/ScreenTimeShared.swift in the app
#  - extensions, embedded in the app:
#      SalahMateWidget  - home-screen + lock-screen widgets + the Dynamic Island prayer Live Activity
#      SalahMateMonitor - Screen Time: locks/unlocks apps at prayer times while the app is closed
#      SalahMateShield  - Screen Time: the "Time for salah" screen shown on a locked app
#      SalahMateAction  - Screen Time: the "I've prayed" / "Emergency" buttons on that screen
#                         (only with SHIELDBUTTONS=on: its app ID needs Apple's Family Controls
#                          distribution approval too; without it the screen's button just closes the app)
# Safe to run more than once. Run from app/ios/App:  ruby ../scripts/setup_ios.rb
# SCREENTIME=off leaves out Screen Time (Family Controls distribution is approved, so it is on by default).
require 'xcodeproj'

proj = Xcodeproj::Project.open('App.xcodeproj')
app = proj.targets.find { |t| t.name == 'App' } or abort('App target not found')
app_group = proj.main_group.children.find { |g| g.respond_to?(:path) && g.path == 'App' } || proj.main_group.find_subpath('App', true)
SCREENTIME = ENV.fetch('SCREENTIME', 'on') != 'off'
SHIELDBUTTONS = SCREENTIME && ENV.fetch('SHIELDBUTTONS', 'off') == 'on'
VERSION = app.build_configurations.first.build_settings['MARKETING_VERSION'] || '1.0'
BUILD = app.build_configurations.first.build_settings['CURRENT_PROJECT_VERSION'] || '1'

def file_in(group, path)
  group.files.find { |f| f.path == path } || group.new_reference(path)
end

unless app_group.files.any? { |f| f.path == 'GoogleService-Info.plist' }
  app.resources_build_phase.add_file_reference(app_group.new_reference('GoogleService-Info.plist'))
  puts 'Added GoogleService-Info.plist'
end
file_in(app_group, 'App.entitlements')

# The adhan clips (one per voice), used as the prayer-time notification sound
Dir.glob('App/adhan*.wav').sort.each do |f|
  name = File.basename(f)
  next if app_group.files.any? { |r| r.path == name }
  app.resources_build_phase.add_file_reference(app_group.new_reference(name))
  puts "Added #{name}"
end
app.build_configurations.each do |c|
  c.build_settings['CODE_SIGN_ENTITLEMENTS'] = 'App/App.entitlements'
  # ActivityKit (Live Activities) only exists from iOS 16.1; weak-link it so the app still opens on 16.0
  flags = Array(c.build_settings['OTHER_LDFLAGS'] || ['$(inherited)'])
  flags += ['-weak_framework', 'ActivityKit'] unless flags.include?('ActivityKit')
  c.build_settings['OTHER_LDFLAGS'] = flags
end
unless app_group.files.any? { |f| f.path == 'PrivacyInfo.xcprivacy' }
  app.resources_build_phase.add_file_reference(app_group.new_reference('PrivacyInfo.xcprivacy'))
  puts 'Added PrivacyInfo.xcprivacy'
end
unless SCREENTIME
  ent = File.read('App/App.entitlements')
  File.write('App/App.entitlements', ent.sub(%r{\s*<key>com\.apple\.developer\.family-controls</key>\s*<true/>}, ''))
  puts 'Screen Time left out of this build (SCREENTIME=off)'
end

# App-side Screen Time code
plugin_ref = file_in(app_group, 'ScreenTimePlugin.swift')
app.add_file_references([plugin_ref]) unless app.source_build_phase.files_references.include?(plugin_ref)
shared_group = proj.main_group.children.find { |g| g.respond_to?(:path) && g.path == 'Shared' } || proj.main_group.new_group('Shared', 'Shared')
shared_ref = file_in(shared_group, 'ScreenTimeShared.swift')
app.add_file_references([shared_ref]) unless app.source_build_phase.files_references.include?(shared_ref)
# Salah Lock (the person's own lock) + its schedules
lock_ref = file_in(shared_group, 'SalahLockShared.swift')
app.add_file_references([lock_ref]) unless app.source_build_phase.files_references.include?(lock_ref)
lock_sched_ref = file_in(shared_group, 'SalahLockSchedule.swift')
app.add_file_references([lock_sched_ref]) unless app.source_build_phase.files_references.include?(lock_sched_ref)

# Dynamic Island / lock-screen Live Activity: shared model + app-side controller
live_ref = file_in(shared_group, 'PrayerLiveShared.swift')
app.add_file_references([live_ref]) unless app.source_build_phase.files_references.include?(live_ref)
live_ctl = file_in(app_group, 'LiveActivity.swift')
app.add_file_references([live_ctl]) unless app.source_build_phase.files_references.include?(live_ctl)

embed = app.copy_files_build_phases.find { |p| p.name == 'Embed Foundation Extensions' } ||
        app.new_copy_files_build_phase('Embed Foundation Extensions')
embed.symbol_dst_subfolder_spec = :plug_ins

def add_extension(proj, app, embed, name, bundle_id, sources, frameworks, extra_refs = [], min_ios = '16.0')
  return if proj.targets.any? { |t| t.name == name }
  t = proj.new_target(:app_extension, name, :ios, min_ios)
  group = proj.main_group.new_group(name, name)
  t.add_file_references(sources.map { |s| group.new_reference(s) } + extra_refs)
  t.resources_build_phase.add_file_reference(group.new_reference('PrivacyInfo.xcprivacy'))
  group.new_reference('Info.plist')
  group.new_reference("#{name}.entitlements")
  t.build_configurations.each do |c|
    s = c.build_settings
    s['PRODUCT_BUNDLE_IDENTIFIER'] = bundle_id
    s['PRODUCT_NAME'] = '$(TARGET_NAME)'
    s['INFOPLIST_FILE'] = "#{name}/Info.plist"
    s['GENERATE_INFOPLIST_FILE'] = 'NO'
    s['CODE_SIGN_ENTITLEMENTS'] = "#{name}/#{name}.entitlements"
    s['SWIFT_VERSION'] = '5.0'
    s['TARGETED_DEVICE_FAMILY'] = '1,2'
    s['IPHONEOS_DEPLOYMENT_TARGET'] = min_ios
    s['MARKETING_VERSION'] = VERSION
    s['CURRENT_PROJECT_VERSION'] = BUILD
    s['SKIP_INSTALL'] = 'YES'
    s['APPLICATION_EXTENSION_API_ONLY'] = 'YES'
    s['LD_RUNPATH_SEARCH_PATHS'] = ['$(inherited)', '@executable_path/Frameworks', '@executable_path/../../Frameworks']
  end
  t.add_system_framework(frameworks)
  bf = embed.add_file_reference(t.product_reference, true)
  bf.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
  app.add_dependency(t)
  puts "Added #{name} extension"
end

# Live Activities need iOS 16.2, so the widget extension targets 16.2 (the app itself still runs on 16.0)
add_extension(proj, app, embed, 'SalahMateWidget', 'app.niskaram.widget', ['SalahMateWidget.swift', 'MoreWidgets.swift', 'PrayerLiveActivity.swift'], %w[WidgetKit SwiftUI ActivityKit AppIntents], [live_ref], '16.2')
if SCREENTIME
  add_extension(proj, app, embed, 'SalahMateMonitor', 'app.niskaram.monitor', ['SalahMonitor.swift'], %w[DeviceActivity ManagedSettings FamilyControls], [shared_ref, lock_ref])
  add_extension(proj, app, embed, 'SalahMateShield', 'app.niskaram.shield', ['SalahShield.swift'], %w[ManagedSettings ManagedSettingsUI FamilyControls], [lock_ref])
  if SHIELDBUTTONS
    add_extension(proj, app, embed, 'SalahMateAction', 'app.niskaram.shieldaction', ['SalahAction.swift'], %w[DeviceActivity ManagedSettings FamilyControls], [shared_ref, lock_ref, lock_sched_ref])
  end
end

proj.save
