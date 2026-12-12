package com.averentium.viafidei.monthyearwheel

import android.graphics.Color
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.types.ColorCompat

/**
 * The wheels as the app's pages use them: `requireNativeView("MonthYearWheel")`.
 * The props are the ones of src/NativeWheel.ts, and the same on iOS.
 */
class MonthYearWheelModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MonthYearWheel")

    View(MonthYearWheelView::class) {
      Events("onPick")

      Prop("months") { view: MonthYearWheelView, months: List<String> ->
        view.months = months
      }
      Prop("years") { view: MonthYearWheelView, years: List<String> ->
        view.years = years
      }
      Prop("firstYear") { view: MonthYearWheelView, year: Int ->
        view.firstYear = year
      }
      Prop("month") { view: MonthYearWheelView, month: Int ->
        view.month = month
      }
      Prop("year") { view: MonthYearWheelView, year: Int ->
        view.year = year
      }
      Prop("yearFirst") { view: MonthYearWheelView, yearFirst: Boolean ->
        view.yearFirst = yearFirst
      }
      Prop("ink") { view: MonthYearWheelView, ink: Color ->
        view.ink = ColorCompat.toArgb(ink)
      }
      Prop("dark") { view: MonthYearWheelView, dark: Boolean ->
        view.dark = dark
      }
      Prop("fontSize") { view: MonthYearWheelView, size: Float ->
        view.fontSize = size
      }
      Prop("monthLabel") { view: MonthYearWheelView, label: String ->
        view.monthLabel = label
      }
      Prop("yearLabel") { view: MonthYearWheelView, label: String ->
        view.yearLabel = label
      }
      Prop("earlierLabel") { view: MonthYearWheelView, label: String ->
        view.earlierLabel = label
      }
      Prop("laterLabel") { view: MonthYearWheelView, label: String ->
        view.laterLabel = label
      }
      Prop("monthId") { view: MonthYearWheelView, id: String ->
        view.monthId = id
      }
      Prop("yearId") { view: MonthYearWheelView, id: String ->
        view.yearId = id
      }

      OnViewDidUpdateProps { view: MonthYearWheelView ->
        view.show()
      }
    }
  }
}
