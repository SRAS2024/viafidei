package com.averentium.viafidei.monthyearwheel

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.os.Build
import android.view.GestureDetector
import android.view.MotionEvent
import android.view.ViewConfiguration
import android.view.animation.DecelerateInterpolator
import android.widget.NumberPicker
import android.widget.Scroller
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * The system's wheel, moved by the app: NumberPicker draws the rows and the lines, and everything
 * that turns it is here.
 *
 * Its own way with a finger is not used. It opens the keyboard on a tap, cuts a flick down to an
 * eighth of its speed (some three rows: a year of birth would take twenty of them), miscounts taps
 * that follow each other quickly, and can stop between two rows. Here the wheel follows the finger,
 * a flick goes as far as it does in a list, a tap on a row brings that row, a row that is held
 * brings the ones after it too, and the wheel always comes to rest on a row.
 */
@SuppressLint("ViewConstructor")
internal class Wheel(
  context: Context,
  rows: List<String>,
  row: Int,
  /** The time from one row to the next while a row is held (ms). */
  private val pace: Long,
  /** Told each row that comes between the lines under a finger, and at once the one a turn goes to. */
  private val onRow: (Int) -> Unit,
  /** Told when the wheel has come to rest. */
  private val onRest: () -> Unit
) : NumberPicker(context) {
  /** The choice: the row between the lines or, while the wheel rolls to a certain row, that one. */
  var row = row
    private set

  private val roller = Scroller(context, DecelerateInterpolator())
  /** How far the roller has brought the wheel, in pixels. */
  private var rolled = 0
  /** It rolls to `row`, which has been told: the rows on the way are not. */
  private var turning = false
  /** A flick has sent it off. */
  private var flying = false
  /** The scroll offset of a wheel that stands on a row. */
  private var level = 0

  init {
    minValue = 0
    maxValue = rows.lastIndex
    displayedValues = rows.toTypedArray()
    value = row
    wrapSelectorWheel = false
    setOnValueChangedListener { _, _, now -> if (!turning) choose(now) }
    // Its box for typing is put away: the wheel draws every row, and no keyboard opens on it.
    for (i in 0 until childCount) getChildAt(i).visibility = INVISIBLE
    // A physical keyboard stops at the column (WheelColumn), not again at the wheel in it.
    isFocusable = false
  }

  /** The distance from one row to the next, once the wheel has been laid out. */
  private val rowHeight get() = max(1, computeVerticalScrollRange() / (maxValue + 1))

  /** Where the wheel stands, in pixels from its first row. */
  private val place get() = value * rowHeight - (computeVerticalScrollOffset() - level)

  private fun rowAt(place: Int) = (place / rowHeight.toFloat()).roundToInt()

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    super.onLayout(changed, left, top, right, bottom)
    if (!changed) return
    // In a new size NumberPicker stands on its row.
    level = computeVerticalScrollOffset()
    roller.forceFinished(true)
    rest()
  }

  // What turns it.

  /** Turns so many rows, not past the ends; true when there is one to turn to. */
  fun turn(by: Int): Boolean {
    val to = (row + by).coerceIn(0, maxValue)
    if (to == row) return false
    // With the phone's animations off it is simply there.
    val still = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ValueAnimator.areAnimatorsEnabled()
    rollTo(to, if (still) 0 else if (abs(by) == 1) ONE_ROW else MANY_ROWS)
    return true
  }

  /** Rolls to this row, which is the choice from now on. */
  private fun rollTo(to: Int, time: Int) {
    flying = false
    turning = true
    choose(to)
    roller.startScroll(0, 0, 0, place - to * rowHeight, time)
    roll()
  }

  /** Goes the way a list goes at this speed, to the row nearest its end. */
  private fun fling(speed: Int) {
    roller.fling(0, 0, 0, speed, 0, 0, Int.MIN_VALUE, Int.MAX_VALUE)
    val to = rowAt(place - roller.finalY)
    if (roller.duration < ONE_ROW) return rollTo(to.coerceIn(0, maxValue), ONE_ROW)
    flying = true
    turning = false
    roller.finalY = place - to * rowHeight
    roll()
  }

  private fun roll() {
    rolled = 0
    postInvalidateOnAnimation()
  }

  // NumberPicker rolls nothing by itself here: nothing it would do so for reaches it.
  override fun computeScroll() {
    if (roller.isFinished) return
    roller.computeScrollOffset()
    scrollBy(0, roller.currY - rolled)
    rolled = roller.currY
    // Past an end of the wheel there is nothing to wait for.
    if (value == if (roller.finalY > 0) 0 else maxValue) roller.forceFinished(true)
    if (roller.isFinished) rest() else postInvalidateOnAnimation()
  }

  private fun rest() {
    if (turning) value = row
    turning = false
    flying = false
    onRest()
  }

  private fun choose(now: Int) {
    if (now == row) return
    row = now
    onRow(now)
  }

  // A finger.

  private val finger = GestureDetector(context, Finger()).apply {
    // Every tap counts, also the second of two; and a finger that has rested may still drag.
    setOnDoubleTapListener(null)
    setIsLongpressEnabled(false)
  }

  override fun onInterceptTouchEvent(event: MotionEvent) = true

  // A tap only turns the wheel, and for that a screen reader has the column's own actions.
  @SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(event: MotionEvent): Boolean {
    finger.onTouchEvent(event)
    val over = event.actionMasked == MotionEvent.ACTION_UP ||
      event.actionMasked == MotionEvent.ACTION_CANCEL
    if (over) {
      removeCallbacks(hold)
      // Let go between two rows, or on the way to one.
      if (roller.isFinished) rollTo(if (turning) row else rowAt(place), ONE_ROW)
    }
    return true
  }

  /** The row under the finger: -1 is the one above the lines, 1 the one below. */
  private var under = 0
  private var held = false

  private val hold = object : Runnable {
    override fun run() {
      held = true
      if (turn(under)) postDelayed(this, pace)
    }
  }

  private inner class Finger : GestureDetector.SimpleOnGestureListener() {
    private var caught = false
    private var dragging = false
    /** What the finger has gone beyond whole pixels. */
    private var part = 0f

    override fun onDown(event: MotionEvent): Boolean {
      // The page the wheel is on does not scroll with it.
      parent.requestDisallowInterceptTouchEvent(true)
      caught = flying
      dragging = false
      held = false
      flying = false
      roller.forceFinished(true)
      under = event.y.toInt() / rowHeight - 1
      if (!caught && under != 0) {
        postDelayed(hold, ViewConfiguration.getLongPressTimeout().toLong())
      }
      return true
    }

    override fun onScroll(down: MotionEvent?, now: MotionEvent, dx: Float, dy: Float): Boolean {
      if (dragging) {
        part -= dy
        val pixels = part.toInt()
        part -= pixels
        scrollBy(0, pixels)
        invalidate()
        return true
      }
      // So far it took to tell a drag from a tap: the wheel moves with what follows.
      dragging = true
      part = 0f
      removeCallbacks(hold)
      turning = false
      choose(value)
      return true
    }

    override fun onFling(down: MotionEvent?, up: MotionEvent, vx: Float, vy: Float): Boolean {
      fling(vy.toInt())
      return true
    }

    override fun onSingleTapUp(event: MotionEvent): Boolean {
      // A tap that has caught a flick was to stop it, and a held row has turned already.
      if (!caught && !held) turn(under)
      return true
    }
  }

  private companion object {
    const val ONE_ROW = 300
    const val MANY_ROWS = 600
  }
}
