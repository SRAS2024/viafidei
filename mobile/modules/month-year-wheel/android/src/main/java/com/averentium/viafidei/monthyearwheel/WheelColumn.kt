package com.averentium.viafidei.monthyearwheel

import android.annotation.SuppressLint
import android.content.Context
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.view.ContextThemeWrapper
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.accessibility.AccessibilityEvent
import android.widget.FrameLayout
import android.widget.SeekBar
import androidx.core.view.AccessibilityDelegateCompat
import androidx.core.view.ViewCompat
import androidx.core.view.accessibility.AccessibilityNodeInfoCompat
import androidx.core.view.accessibility.AccessibilityNodeInfoCompat.AccessibilityActionCompat

/**
 * One column: a wheel of these rows, and the one stop a screen reader or a physical keyboard has
 * for it.
 *
 * NumberPicker's own words for TalkBack are three buttons without a name for the whole. Here the
 * column speaks for it: its name and its value, a row up or down, and for the years ten at a time.
 */
@SuppressLint("ViewConstructor")
internal class WheelColumn(
  context: Context,
  style: Int,
  ink: Int,
  size: Float,
  private val rows: List<String>,
  row: Int,
  /** The years: they can also be turned ten at a time. */
  private val tens: Boolean,
  onRow: (Int) -> Unit
) : FrameLayout(context) {
  // A held row turns the wheel on at the pace of the system's own date wheels.
  private val wheel =
    Wheel(themed(context, style, size), rows, row, if (tens) 100 else 200, onRow, ::sayValue)
  private var id = ""
  private var earlier = ""
  private var later = ""

  init {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      wheel.textColor = ink
      wheel.textSize = size
    }
    addView(wheel, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))

    isFocusable = true
    foreground = wheel.context.getDrawable(R.drawable.month_year_wheel_ring)
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
    wheel.importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    ViewCompat.setScreenReaderFocusable(this, true)
    ViewCompat.setAccessibilityDelegate(this, Stop())
    sayValue()
  }

  fun name(label: String, id: String, earlier: String = "", later: String = "") {
    contentDescription = label
    this.id = id
    this.earlier = earlier
    this.later = later
  }

  /**
   * TalkBack says a value that changes under its cursor: the one a turn goes to at once, and the
   * one a finger chooses when the wheel has come to rest.
   */
  private fun sayValue() {
    ViewCompat.setStateDescription(this, rows[wheel.row])
  }

  /** For a screen reader or a physical keyboard: true when the wheel turns. */
  private fun turn(by: Int): Boolean {
    if (!wheel.turn(by)) return false
    sayValue()
    return true
  }

  /** The arrows turn the wheel as they turn the system's own, Page Up and Page Down by ten years. */
  override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
    val by = when (keyCode) {
      KeyEvent.KEYCODE_DPAD_UP -> -1
      KeyEvent.KEYCODE_DPAD_DOWN -> 1
      KeyEvent.KEYCODE_PAGE_UP -> if (tens) -10 else 0
      KeyEvent.KEYCODE_PAGE_DOWN -> if (tens) 10 else 0
      else -> 0
    }
    return turn(by) || super.onKeyDown(keyCode, event)
  }

  /** A finger exploring the screen finds the column, not the wheel's inner parts. */
  override fun onInterceptHoverEvent(event: MotionEvent) = true

  /** What the wheel would say of itself is not passed on. */
  override fun onRequestSendAccessibilityEvent(child: View, event: AccessibilityEvent) = false

  private inner class Stop : AccessibilityDelegateCompat() {
    override fun onInitializeAccessibilityNodeInfo(host: View, info: AccessibilityNodeInfoCompat) {
      super.onInitializeAccessibilityNodeInfo(host, info)
      // As every adjustable control of the app: TalkBack then offers its ways to adjust a value.
      info.className = SeekBar::class.java.name
      info.viewIdResourceName = id
      val back = wheel.row > 0
      val on = wheel.row < rows.lastIndex
      if (on) info.addAction(AccessibilityActionCompat.ACTION_SCROLL_FORWARD)
      if (back) info.addAction(AccessibilityActionCompat.ACTION_SCROLL_BACKWARD)
      if (!tens) return
      if (back) info.addAction(AccessibilityActionCompat(R.id.month_year_wheel_earlier, earlier))
      if (on) info.addAction(AccessibilityActionCompat(R.id.month_year_wheel_later, later))
    }

    override fun performAccessibilityAction(host: View, action: Int, args: Bundle?) = when (action) {
      AccessibilityNodeInfoCompat.ACTION_SCROLL_FORWARD -> turn(1)
      AccessibilityNodeInfoCompat.ACTION_SCROLL_BACKWARD -> turn(-1)
      R.id.month_year_wheel_earlier -> turn(-10)
      R.id.month_year_wheel_later -> turn(10)
      else -> super.performAccessibilityAction(host, action, args)
    }
  }

  private companion object {
    /** The size NumberPicker gives its text (sp), in every version of the Material theme. */
    const val THEME_SIZE = 14f

    /**
     * NumberPicker takes its text's colour and size from its theme and the phone's text size.
     * From Android 10 on both can be set as well, which also leaves out the uneven scaling of
     * large text in Android 14.
     */
    fun themed(context: Context, style: Int, size: Float): Context =
      ContextThemeWrapper(context, style).apply {
        val scale = size / (THEME_SIZE * context.resources.displayMetrics.density)
        applyOverrideConfiguration(Configuration().apply { fontScale = scale })
      }
  }
}
