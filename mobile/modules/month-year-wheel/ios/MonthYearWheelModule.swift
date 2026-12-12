import ExpoModulesCore

/// The wheel as the app's pages use it: `requireNativeView("MonthYearWheel")`.
/// The props are the ones of src/NativeWheel.ts, and the same on Android.
public final class MonthYearWheelModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MonthYearWheel")

    View(MonthYearWheelView.self) {
      Events("onPick")

      Prop("months") { (view: MonthYearWheelView, months: [String]) in
        view.wheel.months = months
      }
      Prop("years") { (view: MonthYearWheelView, years: [String]) in
        view.wheel.years = years
      }
      Prop("firstYear") { (view: MonthYearWheelView, year: Int) in
        view.wheel.firstYear = year
      }
      Prop("month") { (view: MonthYearWheelView, month: Int) in
        view.wheel.month = month
      }
      Prop("year") { (view: MonthYearWheelView, year: Int) in
        view.wheel.year = year
      }
      Prop("yearFirst") { (view: MonthYearWheelView, yearFirst: Bool) in
        view.wheel.yearFirst = yearFirst
      }
      Prop("ink") { (view: MonthYearWheelView, ink: UIColor) in
        view.wheel.ink = ink
      }
      // The band and the fading rows are drawn by the system, in the app's light or dark.
      Prop("dark") { (view: MonthYearWheelView, dark: Bool) in
        view.wheel.overrideUserInterfaceStyle = dark ? .dark : .light
      }
      Prop("fontSize") { (view: MonthYearWheelView, size: Double) in
        view.wheel.fontSize = size
      }
      Prop("monthLabel") { (view: MonthYearWheelView, label: String) in
        view.wheel.monthLabel = label
      }
      Prop("yearLabel") { (view: MonthYearWheelView, label: String) in
        view.wheel.yearLabel = label
      }
      Prop("earlierLabel") { (view: MonthYearWheelView, label: String) in
        view.wheel.earlierLabel = label
      }
      Prop("laterLabel") { (view: MonthYearWheelView, label: String) in
        view.wheel.laterLabel = label
      }
      Prop("monthId") { (view: MonthYearWheelView, id: String) in
        view.wheel.monthId = id
      }
      Prop("yearId") { (view: MonthYearWheelView, id: String) in
        view.wheel.yearId = id
      }

      OnViewDidUpdateProps { (view: MonthYearWheelView) in
        view.wheel.show()
      }
    }
  }
}

/// The wheel on a React page, as large as the page's style makes it.
final class MonthYearWheelView: ExpoView {
  let wheel = MonthYearWheel()
  let onPick = EventDispatcher()

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    wheel.onPick = { [weak self] month, year in
      self?.onPick(["month": month, "year": year])
    }
    addSubview(wheel)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    wheel.frame = bounds
  }
}
