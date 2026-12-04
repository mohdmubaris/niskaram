# Adds the parts of the iPhone app that `npx cap sync` doesn't manage:
#  - GoogleService-Info.plist (Firebase: Google sign-in + push)
#  - App.entitlements (App Group shared with the widget)
#  - the SalahMateWidget extension (home-screen + lock-screen widgets), embedded in the app
# Safe to run more than once. Run from app/ios/App:  ruby ../scripts/setup_ios.rb
require 'xcodeproj'

proj = Xcodeproj::Project.open('App.xcodeproj')
app = proj.targets.find { |t| t.name == 'App' } or abort('App target not found')
app_group = proj.main_group.children.find { |g| g.respond_to?(:path) && g.path == 'App' } || proj.main_group.find_subpath('App', true)

unless app_group.files.any? { |f| f.path == 'GoogleService-Info.plist' }
  ref = app_group.new_reference('GoogleService-Info.plist')
  app.resources_build_phase.add_file_reference(ref)
  puts 'Added GoogleService-Info.plist'
end
app_group.new_reference('App.entitlements') unless app_group.files.any? { |f| f.path == 'App.entitlements' }
app.build_configurations.each { |c| c.build_settings['CODE_SIGN_ENTITLEMENTS'] = 'App/App.entitlements' }

unless proj.targets.any? { |t| t.name == 'SalahMateWidget' }
  version = app.build_configurations.first.build_settings['MARKETING_VERSION'] || '1.0'
  build = app.build_configurations.first.build_settings['CURRENT_PROJECT_VERSION'] || '1'
  w = proj.new_target(:app_extension, 'SalahMateWidget', :ios, '16.0')
  group = proj.main_group.new_group('SalahMateWidget', 'SalahMateWidget')
  w.add_file_references([group.new_reference('SalahMateWidget.swift')])
  group.new_reference('Info.plist')
  group.new_reference('SalahMateWidget.entitlements')
  w.build_configurations.each do |c|
    s = c.build_settings
    s['PRODUCT_BUNDLE_IDENTIFIER'] = 'app.niskaram.widget'
    s['PRODUCT_NAME'] = '$(TARGET_NAME)'
    s['INFOPLIST_FILE'] = 'SalahMateWidget/Info.plist'
    s['GENERATE_INFOPLIST_FILE'] = 'NO'
    s['CODE_SIGN_ENTITLEMENTS'] = 'SalahMateWidget/SalahMateWidget.entitlements'
    s['SWIFT_VERSION'] = '5.0'
    s['TARGETED_DEVICE_FAMILY'] = '1,2'
    s['IPHONEOS_DEPLOYMENT_TARGET'] = '16.0'
    s['MARKETING_VERSION'] = version
    s['CURRENT_PROJECT_VERSION'] = build
    s['SKIP_INSTALL'] = 'YES'
    s['APPLICATION_EXTENSION_API_ONLY'] = 'YES'
    s['LD_RUNPATH_SEARCH_PATHS'] = ['$(inherited)', '@executable_path/Frameworks', '@executable_path/../../Frameworks']
  end
  w.add_system_framework(%w[WidgetKit SwiftUI])
  embed = app.copy_files_build_phases.find { |p| p.name == 'Embed Foundation Extensions' } ||
          app.new_copy_files_build_phase('Embed Foundation Extensions')
  embed.symbol_dst_subfolder_spec = :plug_ins
  bf = embed.add_file_reference(w.product_reference, true)
  bf.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
  app.add_dependency(w)
  puts 'Added SalahMateWidget extension'
end

proj.save
