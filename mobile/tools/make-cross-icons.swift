// Renders Via Fidei's two Android glyph icons from their SVG drawings (the SVGs are the
// source; this only rasterises them, with AppKit's own SVG renderer):
//
//   swift tools/make-cross-icons.swift [preview dir]      (run in mobile/)
//
//   assets/images/cross-outline.svg            -> assets/images/notification-icon.png
//       96 x 96 px = the 24 dp notification small icon at xxxhdpi; expo-notifications
//       (app.config.ts, plugin `icon`) scales it to every density. Every edge of the
//       drawing is on a whole dp, so 1x, 2x, 3x and 4x stay sharp.
//   assets/images/cross-outline-monochrome.svg -> assets/images/monochrome-icon.png
//       1024 x 1024 px = the 108 dp adaptive-icon layer; app.config.ts
//       `android.adaptiveIcon.monochromeImage` (Android 13+ themed icons).
//
// Checks what Android needs: only white (any alpha) on transparent, and for the launcher
// layer every visible pixel inside the 66 dp safe-zone circle. With a preview directory it
// also writes each icon on a dark and a light ground, and the notification icon at 24 px.
import AppKit
import Foundation

func fail(_ s: String) -> Never {
  FileHandle.standardError.write((s + "\n").data(using: .utf8)!)
  exit(1)
}

let fm = FileManager.default
let root = URL(fileURLWithPath: fm.currentDirectoryPath)
let images = root.appendingPathComponent("assets/images")
let previewDir = CommandLine.arguments.count > 1
  ? URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true) : nil
if let p = previewDir { try? fm.createDirectory(at: p, withIntermediateDirectories: true) }

func bitmap(_ side: Int) -> NSBitmapImageRep {
  guard let rep = NSBitmapImageRep(
    bitmapDataPlanes: nil, pixelsWide: side, pixelsHigh: side, bitsPerSample: 8,
    samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
    bytesPerRow: 0, bitsPerPixel: 0)
  else { fail("bitmap") }
  rep.size = NSSize(width: side, height: side)
  return rep
}

func render(_ svg: URL, side: Int, ground: NSColor? = nil) -> NSBitmapImageRep {
  guard let image = NSImage(contentsOf: svg) else { fail("cannot read \(svg.path)") }
  let rep = bitmap(side)
  NSGraphicsContext.saveGraphicsState()
  guard let ctx = NSGraphicsContext(bitmapImageRep: rep) else { fail("context") }
  NSGraphicsContext.current = ctx
  ctx.imageInterpolation = .high
  let rect = NSRect(x: 0, y: 0, width: side, height: side)
  if let ground = ground {
    ground.setFill()
    rect.fill()
  } else {
    NSColor.clear.setFill()
    rect.fill(using: .copy)
  }
  image.draw(in: rect, from: .zero, operation: .sourceOver, fraction: 1)
  NSGraphicsContext.restoreGraphicsState()
  return rep
}

func write(_ rep: NSBitmapImageRep, _ url: URL) {
  guard let data = rep.representation(using: .png, properties: [:]) else { fail("png") }
  do { try data.write(to: url) } catch { fail("cannot write \(url.path)") }
  print("wrote \(url.lastPathComponent) \(rep.pixelsWide)x\(rep.pixelsHigh)")
}

/// Every pixel white or transparent; returns the visible pixels' farthest distance from the
/// centre, as a fraction of the side, and how many are visible.
func check(_ rep: NSBitmapImageRep, name: String) -> (reach: Double, visible: Int) {
  let side = rep.pixelsWide
  var reach = 0.0
  var visible = 0
  for y in 0..<side {
    for x in 0..<side {
      guard let c = rep.colorAt(x: x, y: y) else { continue }
      if c.alphaComponent < 0.004 { continue }
      visible += 1
      if c.redComponent < 0.98 || c.greenComponent < 0.98 || c.blueComponent < 0.98 {
        fail("\(name): pixel (\(x),\(y)) is not white")
      }
      let dx = (Double(x) + 0.5) / Double(side) - 0.5
      let dy = (Double(y) + 0.5) / Double(side) - 0.5
      reach = max(reach, (dx * dx + dy * dy).squareRoot())
    }
  }
  if visible == 0 { fail("\(name): nothing drawn") }
  return (reach, visible)
}

// Notification small icon.
let notificationSvg = images.appendingPathComponent("cross-outline.svg")
let notification = render(notificationSvg, side: 96)
let n = check(notification, name: "notification-icon")
write(notification, images.appendingPathComponent("notification-icon.png"))
// The 2 dp ring at 4x: well over a fifth of the square is ink, and nothing reaches past the
// 2 dp margin (a 24 dp square's 1 dp corner area stays empty).
if Double(n.visible) / 9216.0 < 0.2 { fail("notification-icon: outline too thin") }

// Themed launcher layer.
let monoSvg = images.appendingPathComponent("cross-outline-monochrome.svg")
let mono = render(monoSvg, side: 1024)
let m = check(mono, name: "monochrome-icon")
let safe = 33.0 / 108.0
if m.reach > safe { fail("monochrome-icon reaches \(m.reach * 108) dp from the centre (> 33)") }
write(mono, images.appendingPathComponent("monochrome-icon.png"))
print(String(format: "monochrome reach %.1f dp of 33 dp safe zone", m.reach * 108))

if let p = previewDir {
  let dark = NSColor(srgbRed: 0.11, green: 0.11, blue: 0.12, alpha: 1)
  let light = NSColor(srgbRed: 0.42, green: 0.45, blue: 0.5, alpha: 1)
  write(render(notificationSvg, side: 24, ground: dark), p.appendingPathComponent("notification-24px-dark.png"))
  write(render(notificationSvg, side: 72, ground: dark), p.appendingPathComponent("notification-72px-dark.png"))
  write(render(notificationSvg, side: 96, ground: light), p.appendingPathComponent("notification-96px-grey.png"))
  write(render(monoSvg, side: 432, ground: dark), p.appendingPathComponent("monochrome-432px-dark.png"))
}
