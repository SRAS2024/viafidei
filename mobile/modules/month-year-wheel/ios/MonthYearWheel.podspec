Pod::Spec.new do |s|
  s.name           = 'MonthYearWheel'
  s.version        = '1.0.0'
  s.summary        = "A month and a year on the system's own wheel"
  s.description    = 'One UIPickerView with a column of months and a column of years, for the month and year of birth.'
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
