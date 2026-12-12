import UIKit

/// The wheel's two columns.
enum WheelColumn {
  case month
  case year
}

/**
 A month and a year on the system's own wheel: one UIPickerView with two columns. It knows nothing
 of React: MonthYearWheelView puts it on the page and gives it its words.

 The month and the year under the band are told as they pass, not only once the wheel has come to
 rest, so the choice is what the reader saw when they pressed Done.

 For VoiceOver each column is one adjustable stop of our own ("Month, May", "Year, 1990"): the
 stops UIPickerView makes take a name but no actions, and a column of more than a hundred years is
 only quick to swipe through ten years at a time.
 */
final class MonthYearWheel: UIView {
  // MARK: What it shows (set together, then `show`)

  var months: [String] = [] { didSet { rowsChanged = rowsChanged || months != oldValue } }
  /// One row for each year from `firstYear` on, as it is drawn and spoken ("1990", "1990년").
  var years: [String] = [] { didSet { rowsChanged = rowsChanged || years != oldValue } }
  var firstYear = 1900 { didSet { placeChanged = placeChanged || firstYear != oldValue } }
  /// The month (1 to 12) and the year the wheel opens on, or is put on by the page later.
  var month = 1 { didSet { placeChanged = placeChanged || month != oldValue } }
  var year = 1900 { didSet { placeChanged = placeChanged || year != oldValue } }
  /// The year's column stands first (Korean, Chinese).
  var yearFirst = false { didSet { rowsChanged = rowsChanged || yearFirst != oldValue } }
  var ink = UIColor.label { didSet { rowsChanged = rowsChanged || ink != oldValue } }
  /// The size of the rows' text in points, the reader's text size already in it.
  var fontSize: CGFloat = 22 { didSet { rowsChanged = rowsChanged || fontSize != oldValue } }
  var monthLabel = ""
  var yearLabel = ""
  var laterLabel = ""
  var earlierLabel = ""
  var monthId = ""
  var yearId = ""

  /// Told every month and year a finger brings under the band, and every one a screen reader asks for.
  var onPick: ((_ month: Int, _ year: Int) -> Void)?
  /// Says a value VoiceOver does not say by itself.
  var say: (String) -> Void = MonthYearWheel.announce

  // MARK: Its state

  private let picker = UIPickerView()
  private(set) var monthRow = 0
  private(set) var yearRow = 0
  private var rowsChanged = true
  private var placeChanged = true
  private var font = UIFont.systemFont(ofSize: 22)
  /// How wide each column is (its widest row and the space around it).
  private var monthWidth: CGFloat = 0
  private var yearWidth: CGFloat = 0
  private var laidOutWidth: CGFloat = -1
  private var ticker: CADisplayLink?
  private lazy var monthStop = WheelStop(.month, of: self)
  private lazy var yearStop = WheelStop(.year, of: self)

  /// UIPickerView's own space between two columns.
  private static let gap: CGFloat = 5
  /// The words stay this far from the wheel's sides, clear of the band's round ends.
  private static let side: CGFloat = 26
  /// UIPickerView keeps the rows of a column up to this wide in one line; in a wider one the rows
  /// above and below the band stand a little nearer the middle than the chosen row.
  private static let straight: CGFloat = 120

  override init(frame: CGRect) {
    super.init(frame: frame)
    picker.dataSource = self
    picker.delegate = self
    addSubview(picker)
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) {
    fatalError("The wheel is made in code only")
  }

  /// Draws what was set. The wheel stays where the reader has turned it, unless the page moved it.
  func show() {
    monthStop.accessibilityLabel = monthLabel
    monthStop.accessibilityIdentifier = monthId
    yearStop.accessibilityLabel = yearLabel
    yearStop.accessibilityIdentifier = yearId
    yearStop.accessibilityCustomActions = [
      tenYears(earlierLabel, rows: -10),
      tenYears(laterLabel, rows: 10),
    ]
    if placeChanged {
      placeChanged = false
      monthRow = month - 1
      yearRow = year - firstYear
      rowsChanged = true
    }
    if rowsChanged { setNeedsLayout() }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    picker.frame = bounds
    guard bounds.width > 0, !months.isEmpty, !years.isEmpty else { return }
    if rowsChanged || bounds.width != laidOutWidth {
      rowsChanged = false
      laidOutWidth = bounds.width
      monthRow = clamp(monthRow, in: .month)
      yearRow = clamp(yearRow, in: .year)
      measure()
      picker.reloadAllComponents()
      picker.selectRow(monthRow, inComponent: component(of: .month), animated: false)
      picker.selectRow(yearRow, inComponent: component(of: .year), animated: false)
    }
    // Together the two stops cover the whole wheel, so a finger exploring it always finds one.
    let middle = columnsLeft + width(of: column(at: 0)) + Self.gap / 2
    let first = CGRect(x: 0, y: 0, width: middle, height: bounds.height)
    let second = CGRect(x: middle, y: 0, width: bounds.width - middle, height: bounds.height)
    monthStop.accessibilityFrameInContainerSpace = yearFirst ? second : first
    yearStop.accessibilityFrameInContainerSpace = yearFirst ? first : second
  }

  /// Where the two columns begin: UIPickerView keeps them in the middle of the wheel.
  private var columnsLeft: CGFloat {
    max((bounds.width - monthWidth - yearWidth - Self.gap) / 2, 0)
  }

  /// A finger beside the columns turns the nearer one: the whole band is the wheel's.
  override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
    guard self.point(inside: point, with: event) else { return nil }
    let near = min(max(point.x, columnsLeft + 1), bounds.width - columnsLeft - 1)
    return super.hitTest(CGPoint(x: near, y: point.y), with: event)
  }

  override func traitCollectionDidChange(_ previous: UITraitCollection?) {
    super.traitCollectionDidChange(previous)
    // Bold Text turned on or off while the wheel is open.
    if previous?.legibilityWeight != traitCollection.legibilityWeight {
      rowsChanged = true
      setNeedsLayout()
    }
  }

  // MARK: Following the finger

  override func didMoveToWindow() {
    super.didMoveToWindow()
    ticker?.invalidate()
    ticker = nil
    guard window != nil else { return }
    let link = CADisplayLink(target: Follower(self), selector: #selector(Follower.tick))
    link.preferredFrameRateRange = CAFrameRateRange(minimum: 15, maximum: 60, preferred: 30)
    link.add(to: .main, forMode: .common)
    ticker = link
  }

  /// Tells the month and the year under the band when a finger has brought others there.
  fileprivate func follow() {
    guard !rowsChanged, laidOutWidth > 0 else { return }
    let month = picker.selectedRow(inComponent: component(of: .month))
    let year = picker.selectedRow(inComponent: component(of: .year))
    guard month >= 0, year >= 0, month != monthRow || year != yearRow else { return }
    monthRow = month
    yearRow = year
    tell()
  }

  private func tell() {
    onPick?(monthRow + 1, firstYear + yearRow)
  }

  // MARK: A screen reader's turns

  /// The value a column is on, in the reader's words.
  fileprivate func value(of column: WheelColumn) -> String? {
    let titles = self.titles(of: column)
    let row = self.row(of: column)
    return titles.indices.contains(row) ? titles[row] : nil
  }

  /// Turns a column so many rows, not past its ends; true when it moved. The wheel rolls there
  /// (with Reduce Motion it is simply there), and the choice is told at once.
  @discardableResult
  fileprivate func turn(_ column: WheelColumn, by rows: Int) -> Bool {
    let from = row(of: column)
    let to = clamp(from + rows, in: column)
    guard to != from else { return false }
    switch column {
    case .month: monthRow = to
    case .year: yearRow = to
    }
    picker.selectRow(
      to, inComponent: component(of: column), animated: !UIAccessibility.isReduceMotionEnabled)
    tell()
    return true
  }

  /// VoiceOver says a value it has adjusted, but nothing after an action of ours: we say it.
  private func tenYears(_ name: String, rows: Int) -> UIAccessibilityCustomAction {
    UIAccessibilityCustomAction(name: name) { [weak self] _ in
      guard let self else { return false }
      let moved = self.turn(.year, by: rows)
      self.say(self.value(of: .year) ?? "")
      return moved
    }
  }

  private static func announce(_ text: String) {
    guard UIAccessibility.isVoiceOverRunning, !text.isEmpty else { return }
    let words = NSMutableAttributedString(string: text)
    let whole = NSRange(location: 0, length: words.length)
    if let language = UIApplication.shared.accessibilityLanguage {
      // The app's, where it is not the phone's (modules/screen-reader): the stops take it from
      // there by themselves, an announcement has to be given it.
      words.addAttribute(.accessibilitySpeechLanguage, value: language, range: whole)
    }
    if #available(iOS 17.0, *) {
      // Not cut off by the double tap's own sounds and words.
      words.addAttribute(
        .accessibilitySpeechAnnouncementPriority, value: UIAccessibilityPriority.high, range: whole)
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) {
      UIAccessibility.post(notification: .announcement, argument: words)
    }
  }

  override var accessibilityElements: [Any]? {
    get { yearFirst ? [yearStop, monthStop] : [monthStop, yearStop] }
    set {}
  }

  // MARK: Its columns

  private func component(of column: WheelColumn) -> Int {
    (column == .year) == yearFirst ? 0 : 1
  }

  private func column(at component: Int) -> WheelColumn {
    (component == 0) == yearFirst ? .year : .month
  }

  private func titles(of column: WheelColumn) -> [String] {
    column == .month ? months : years
  }

  private func row(of column: WheelColumn) -> Int {
    column == .month ? monthRow : yearRow
  }

  private func clamp(_ row: Int, in column: WheelColumn) -> Int {
    min(max(row, 0), titles(of: column).count - 1)
  }

  private func width(of column: WheelColumn) -> CGFloat {
    column == .month ? monthWidth : yearWidth
  }

  /// One size for every row: the size asked for or, where the widest month and year would not stand
  /// side by side, the largest at which every row is whole. The space around the words follows
  /// their size, as on the system's date wheel, and gives way before the words do.
  private func measure() {
    let room = bounds.width - 2 * Self.side - Self.gap
    var size = fontSize
    var (month, year) = widest(at: size)
    let least = month + year + size
    if least > room, room > 0 {
      size = (size * room / least * 2).rounded(.down) / 2
      (month, year) = widest(at: size)
    }
    font = rowFont(size)
    let space = min(max(room - month - year, 0), size * 2)
    monthWidth = column(of: month, space: space * 0.45)
    yearWidth = column(of: year, space: space * 0.55)
  }

  /// The words and the space around them; no wider than `straight` where the words are not.
  private func column(of words: CGFloat, space: CGFloat) -> CGFloat {
    words <= Self.straight ? min(words + space, Self.straight) : words + space
  }

  private func widest(at size: CGFloat) -> (month: CGFloat, year: CGFloat) {
    let font = rowFont(size)
    let width = { (titles: [String]) in
      titles.map { ceil(($0 as NSString).size(withAttributes: [.font: font]).width) }.max() ?? 0
    }
    return (width(months), width(years))
  }

  /// The system's own face, its figures all of one width so the years stand in line; heavier with
  /// the reader's Bold Text.
  private func rowFont(_ size: CGFloat) -> UIFont {
    .monospacedDigitSystemFont(
      ofSize: size, weight: traitCollection.legibilityWeight == .bold ? .semibold : .regular)
  }
}

// MARK: - The system's wheel

extension MonthYearWheel: UIPickerViewDataSource, UIPickerViewDelegate {
  func numberOfComponents(in pickerView: UIPickerView) -> Int { 2 }

  func pickerView(_ pickerView: UIPickerView, numberOfRowsInComponent component: Int) -> Int {
    titles(of: column(at: component)).count
  }

  func pickerView(_ pickerView: UIPickerView, widthForComponent component: Int) -> CGFloat {
    width(of: column(at: component))
  }

  func pickerView(_ pickerView: UIPickerView, rowHeightForComponent component: Int) -> CGFloat {
    ceil(font.lineHeight * 1.2)
  }

  func pickerView(
    _ pickerView: UIPickerView, viewForRow row: Int, forComponent component: Int,
    reusing view: UIView?
  ) -> UIView {
    let shown = (view as? UILabel) ?? UILabel()
    let titles = self.titles(of: self.column(at: component))
    shown.text = titles.indices.contains(row) ? titles[row] : nil
    shown.font = font
    shown.textColor = ink
    // As the system's date wheel: the months begin at one line, the years stand in the middle.
    shown.textAlignment = self.column(at: component) == .month ? .natural : .center
    return shown
  }

  /// The wheel has come to rest under a finger.
  func pickerView(_ pickerView: UIPickerView, didSelectRow row: Int, inComponent component: Int) {
    follow()
    say(value(of: column(at: component)) ?? "")
  }
}

/// One column for a screen reader: its name, its value, and a row at a time up or down.
private final class WheelStop: UIAccessibilityElement {
  private let column: WheelColumn
  private weak var wheel: MonthYearWheel?

  init(_ column: WheelColumn, of wheel: MonthYearWheel) {
    self.column = column
    self.wheel = wheel
    super.init(accessibilityContainer: wheel)
    accessibilityTraits = .adjustable
  }

  override var accessibilityValue: String? {
    get { wheel?.value(of: column) }
    set {}
  }

  override func accessibilityIncrement() {
    wheel?.turn(column, by: 1)
  }

  override func accessibilityDecrement() {
    wheel?.turn(column, by: -1)
  }
}

/// A display link keeps its target alive; this keeps the wheel free to go.
private final class Follower: NSObject {
  private weak var wheel: MonthYearWheel?

  init(_ wheel: MonthYearWheel) {
    self.wheel = wheel
  }

  @objc func tick() {
    wheel?.follow()
  }
}
