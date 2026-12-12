Pod::Spec.new do |s|
  s.name           = 'ScreenReader'
  s.version        = '1.0.0'
  s.summary        = 'Tells VoiceOver the language of the app'
  s.description    = 'The language of the words an app draws and says, where it is not the language of the phone.'
  s.license        = { type: 'UNLICENSED' }
  s.author         = 'Averentium LLC'
  s.homepage       = 'https://etviafidei.com'
  s.platforms      = { ios: '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = '**/*.{h,m,swift}'
end
