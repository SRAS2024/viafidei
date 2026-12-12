import UIKit

/**
 What VoiceOver is told about the app's words. It knows nothing of React: ScreenReaderModule hands it
 what src/a11y/language.ts has decided.

 VoiceOver reads an app with the phone's own voice unless it is told the language of the words, and
 this app has a language of its own: on an English phone a Spanish page was read by an English
 voice. VoiceOver asks each element for its language and, where the element names none, the
 application. Told there it holds at once for every row, button and heading, for the system's own
 questions and bars, and for the wheel.
 */
@MainActor
enum ScreenReader {
  /// The phone's first language ("en-US"), as it is set for all apps: `Locale.preferredLanguages`
  /// begins with the one this app alone was given in Settings, if it was given one.
  nonisolated static var phoneLanguage: String? {
    let languages = CFPreferencesCopyValue(
      "AppleLanguages" as CFString, kCFPreferencesAnyApplication, kCFPreferencesCurrentUser,
      kCFPreferencesAnyHost)
    return (languages as? [String])?.first ?? Locale.preferredLanguages.first
  }

  /// The language of every word that has none of its own; nil: the phone's, in the voice its reader
  /// has chosen.
  static func setLanguage(_ tag: String?) {
    UIApplication.shared.accessibilityLanguage = tag
  }

  /// Says `text` in the language of `tag`, behind what is being said: an announcement has no element
  /// whose language VoiceOver could ask for.
  static func announce(_ text: String, in tag: String) {
    let words = NSAttributedString(
      string: text,
      attributes: [
        .accessibilitySpeechLanguage: tag,
        .accessibilitySpeechQueueAnnouncement: true,
      ])
    UIAccessibility.post(notification: .announcement, argument: words)
  }

  /**
   React Native says by itself, in English, that a text has links in it ("Link 1 of 3."). It takes
   these sentences in other words from `setLocalizationLanguagePack` (React/Fabric/
   RCTLocalizationProvider.h), each under its English one. The function is looked up by its name, so
   a React Native without it says them in English again and nothing else changes.
   */
  static func setWords(_ words: [String: String]) {
    typealias SetLanguagePack = @convention(c) (NSDictionary) -> Void
    let everywhere = UnsafeMutableRawPointer(bitPattern: -2)  // RTLD_DEFAULT
    guard let found = dlsym(everywhere, "setLocalizationLanguagePack") else { return }
    unsafeBitCast(found, to: SetLanguagePack.self)(words as NSDictionary)
  }
}
