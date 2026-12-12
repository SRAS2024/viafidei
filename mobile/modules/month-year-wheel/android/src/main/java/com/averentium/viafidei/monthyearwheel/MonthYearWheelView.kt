package com.averentium.viafidei.monthyearwheel

import android.content.Context
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.os.Build
import android.view.Gravity
import android.view.View
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max

/**
 * A month and a year on the system's own wheels: two NumberPickers side by side, in the middle of
 * the view.
 *
 * The month and the year between the lines are told as they pass, not only once a wheel has come
 * to rest, so the choice is what the reader saw when they pressed Done.
 */
class MonthYearWheelView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  // What it shows (set together, then `show`).

  var months: List<String> = emptyList()
    set(value) = look(field, value) { field = value }

  /** One row for each year from `firstYear` on, as it is drawn and spoken ("1990", "1990년"). */
  var years: List<String> = emptyList()
    set(value) = look(field, value) { field = value }

  /** The year's column stands first (Korean, Chinese). */
  var yearFirst = false
    set(value) = look(field, value) { field = value }

  var ink = Color.BLACK
    set(value) = look(field, value) { field = value }

  var dark = false
    set(value) = look(field, value) { field = value }

  /** The size of the rows' text in dp, the reader's text size already in it. */
  var fontSize = 22f
    set(value) = look(field, value) { field = value }

  var firstYear = 1900
    set(value) = place(field, value) { field = value }

  /** The month (1 to 12) and the year the wheels open on, or are put on by the page later. */
  var month = 1
    set(value) = place(field, value) { field = value }
  var year = 1900
    set(value) = place(field, value) { field = value }

  var monthLabel = ""
  var yearLabel = ""
  var earlierLabel = ""
  var laterLabel = ""
  var monthId = ""
  var yearId = ""

  /** Told every month and year a finger brings between the lines, or a screen reader asks for. */
  private val onPick by EventDispatcher<Map<String, Any>>()

  // Its state.

  private var monthRow = 0
  private var yearRow = 0
  private var lookChanged = true
  private var placeChanged = true
  private var madeFor = 0
  private var monthColumn: WheelColumn? = null
  private var yearColumn: WheelColumn? = null

  /** The wheels are laid out by Android: React knows only the size of the whole. */
  override val shouldUseAndroidLayout = true

  init {
    orientation = HORIZONTAL
    gravity = Gravity.CENTER
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      // Not a box a password manager fills: the wheels hold an input of their own inside.
      importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
    }
  }

  private inline fun <T> look(was: T, now: T, set: () -> Unit) {
    lookChanged = lookChanged || was != now
    set()
  }

  private inline fun place(was: Int, now: Int, set: () -> Unit) {
    placeChanged = placeChanged || was != now
    set()
  }

  /** Draws what was set. The wheels stay where the reader has turned them, unless the page moved them. */
  fun show() {
    if (placeChanged) {
      placeChanged = false
      monthRow = month - 1
      yearRow = year - firstYear
      lookChanged = true
    }
    if (lookChanged) requestLayout()
    name()
  }

  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    make(MeasureSpec.getSize(widthMeasureSpec))
    super.onMeasure(widthMeasureSpec, heightMeasureSpec)
  }

  /** Makes the two wheels for this width. NumberPicker has its size and colours from the start. */
  private fun make(width: Int) {
    if (width == 0 || months.isEmpty() || years.isEmpty()) return
    if (!lookChanged && width == madeFor) return
    lookChanged = false
    madeFor = width
    monthRow = monthRow.coerceIn(months.indices)
    yearRow = yearRow.coerceIn(years.indices)

    removeAllViews()
    val size = sizeThatFits(width)
    val style = if (dark) R.style.MonthYearWheelDark else R.style.MonthYearWheelLight
    val monthWheel = WheelColumn(context, style, ink, size, months, monthRow, tens = false) { row ->
      monthRow = row
      tell()
    }
    val yearWheel = WheelColumn(context, style, ink, size, years, yearRow, tens = true) { row ->
      yearRow = row
      tell()
    }
    monthColumn = monthWheel
    yearColumn = yearWheel
    name()

    val between = (BETWEEN * density).toInt()
    val inOrder = if (yearFirst) listOf(yearWheel, monthWheel) else listOf(monthWheel, yearWheel)
    inOrder.forEachIndexed { index, column ->
      val words = widest(if (column === monthWheel) months else years, size)
      val wide = max(words + 2 * BESIDE * density, NARROWEST * density)
      addView(
        column,
        LayoutParams(ceil(wide).toInt(), LayoutParams.MATCH_PARENT).apply {
          if (index == 1) marginStart = between
        }
      )
    }
  }

  private fun name() {
    monthColumn?.name(monthLabel, monthId)
    yearColumn?.name(yearLabel, yearId, earlierLabel, laterLabel)
  }

  private fun tell() {
    onPick(mapOf("month" to monthRow + 1, "year" to firstYear + yearRow))
  }

  /**
   * One size, in pixels, for every row: the size asked for or, where the widest month and year
   * would not stand side by side, the largest at which every row is whole.
   */
  private fun sizeThatFits(width: Int): Float {
    val size = fontSize * density
    val words = widest(months, size) + widest(years, size)
    val room = width - (4 * BESIDE + BETWEEN) * density
    return if (words > room && room > 0) floor(size * room / words) else size
  }

  private fun widest(words: List<String>, size: Float): Float {
    val paint = Paint().apply {
      typeface = Typeface.SANS_SERIF
      textSize = size
    }
    return words.maxOf { paint.measureText(it) }
  }

  private val density get() = resources.displayMetrics.density

  private companion object {
    /** dp: the space beside the words of a column, between the columns, and the least width. */
    const val BESIDE = 16f
    const val BETWEEN = 16f
    const val NARROWEST = 64f
  }
}
