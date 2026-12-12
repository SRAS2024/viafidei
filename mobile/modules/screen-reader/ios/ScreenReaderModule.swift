import ExpoModulesCore

/// The functions of index.ts. What VoiceOver is told is told on the main thread, in the order the
/// app asks for it: a message is said in the language that was set before it.
public final class ScreenReaderModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ScreenReader")

    Function("phoneLanguage") { () -> String? in
      ScreenReader.phoneLanguage
    }

    Function("setLanguage") { (tag: String?) in
      DispatchQueue.main.async { ScreenReader.setLanguage(tag) }
    }

    Function("setWords") { (words: [String: String]) in
      DispatchQueue.main.async { ScreenReader.setWords(words) }
    }

    Function("announce") { (text: String, tag: String) in
      DispatchQueue.main.async { ScreenReader.announce(text, in: tag) }
    }
  }
}
