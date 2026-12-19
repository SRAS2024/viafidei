import ExpoModulesCore

/// The functions and the event of index.ts (the same names).
public final class WindowControlsModule: Module {
  private var observer: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("WindowControls")

    Events("onChange")

    Function("uncoveredTop") { () -> Double in
      WindowControls.uncoveredTop
    }

    OnStartObserving("onChange") {
      self.stopObserving()
      self.observer = NotificationCenter.default.addObserver(
        forName: WindowControls.changed, object: nil, queue: .main
      ) { [weak self] _ in
        self?.sendEvent("onChange", ["top": WindowControls.uncoveredTop])
      }
    }

    OnStopObserving("onChange") {
      self.stopObserving()
    }

    OnDestroy {
      self.stopObserving()
    }
  }

  private func stopObserving() {
    if let observer {
      NotificationCenter.default.removeObserver(observer)
    }
    observer = nil
  }
}
