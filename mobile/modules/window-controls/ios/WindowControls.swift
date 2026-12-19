import Foundation

/**
 How far an iPad window's controls (iPadOS 26 and later: close, minimise, zoom, the three dots at
 the top left) reach below the top of the safe area that React Native lays out by, where nothing
 else keeps them clear. It knows nothing of React: the app's SceneDelegate (written by
 plugins/withIosWindowControls.js) sets it each time it measures the window, and
 WindowControlsModule hands it to src/shell/windowControls.ts.

 It is 0 on an iPhone, at full screen, before iPadOS 26 and in a compact-width window (there the
 SceneDelegate gives the whole app that much more safe area). In a regular-width window the
 system's floating tab bar is on top and keeps clear of the controls, so the safe area is left as
 it is and this says how far a header with no tab bar above it (signed out: Log in, Create
 account; a page over the tabs) must move down.
 */
public enum WindowControls {
  static let changed = Notification.Name("ViaFideiWindowControlsChanged")

  private static let lock = NSLock()
  // Guarded by `lock`.
  nonisolated(unsafe) private static var top: Double = 0

  /// Points below the top of the safe area (read on React Native's thread, set on the main one).
  public static var uncoveredTop: Double {
    lock.lock()
    defer { lock.unlock() }
    return top
  }

  /// Set by the scene on the main thread; React is told only when the value changes.
  public static func setUncoveredTop(_ value: Double) {
    lock.lock()
    let moved = top != value
    top = value
    lock.unlock()
    if moved {
      NotificationCenter.default.post(name: changed, object: nil)
    }
  }
}
