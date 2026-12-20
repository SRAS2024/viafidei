Pod::Spec.new do |s|
  s.name           = 'WindowControls'
  s.version        = '1.0.0'
  s.summary        = 'Where an iPad window draws its controls over the app'
  s.description    = 'How far the controls of an iPad window reach below the safe area, for the headers that the system tab bar does not keep clear of them.'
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
