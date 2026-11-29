// Make the app's icon, Android adaptive-icon foreground, splash image and header mark from the
// existing Via Fidei crucifix logo. The logo itself is never redrawn, recoloured or cut out:
// every output is the logo's own pixels, scaled, on the logo's own ivory ground (#FBF8F1).
//
//   swift tools/make-icons.swift <AppIcon-1024.png> <icon-512.png> <out dir>
//
// Outputs (out dir):
//   icon.png                 1024x1024, opaque: the iOS/App Store icon (the logo file as it is).
//   adaptive-foreground.png  1024x1024 (= 108dp), transparent outside a centred square of the
//                            logo, sized so every non-ivory pixel lies inside Android's 66dp
//                            safe-zone circle. The background layer is the same ivory colour
//                            (app.config.ts), so the square's edge is invisible.
//   splash-icon.png          1024x1024, the logo as it is (shown on the ivory splash ground).
//   header-mark.png / @2x / @3x  32pt mark for the app header.
import AppKit
import CoreGraphics
import Foundation

func fail(_ s: String) -> Never { FileHandle.standardError.write((s + "\n").data(using: .utf8)!); exit(1) }
let args = CommandLine.arguments
guard args.count == 4 else { fail("usage: make-icons.swift <AppIcon-1024.png> <icon-512.png> <out dir>") }
let outDir = URL(fileURLWithPath: args[3], isDirectory: true)
try? FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)

func load(_ path: String) -> CGImage {
  guard let i = NSImage(contentsOfFile: path), let c = i.cgImage(forProposedRect: nil, context: nil, hints: nil) else { fail("cannot read \(path)") }
  return c
}
func save(_ img: CGImage, _ name: String) {
  let rep = NSBitmapImageRep(cgImage: img)
  guard let data = rep.representation(using: .png, properties: [:]) else { fail("png encode") }
  try! data.write(to: outDir.appendingPathComponent(name))
  print("wrote \(name) \(img.width)x\(img.height)")
}
func context(_ side: Int, opaque: Bool) -> CGContext {
  let info = opaque ? CGImageAlphaInfo.noneSkipLast.rawValue : CGImageAlphaInfo.premultipliedLast.rawValue
  guard let c = CGContext(data: nil, width: side, height: side, bitsPerComponent: 8, bytesPerRow: 0,
                          space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: info) else { fail("context") }
  c.interpolationQuality = .high
  return c
}

let logo = load(args[1])
guard logo.width == 1024, logo.height == 1024 else { fail("expected the 1024x1024 app icon") }

// Read pixels once to find how far the artwork reaches from the centre.
let ctxRead = context(1024, opaque: false)
ctxRead.draw(logo, in: CGRect(x: 0, y: 0, width: 1024, height: 1024))
let px = ctxRead.data!.bindMemory(to: UInt8.self, capacity: 1024 * 1024 * 4)
let ivory: (Int, Int, Int) = (0xFB, 0xF8, 0xF1)
var maxR2 = 0.0
var edgeMismatch = 0
for y in 0..<1024 {
  for x in 0..<1024 {
    let o = (y * 1024 + x) * 4
    let d = abs(Int(px[o]) - ivory.0) + abs(Int(px[o + 1]) - ivory.1) + abs(Int(px[o + 2]) - ivory.2)
    if d > 12 {
      let dx = Double(x) - 511.5, dy = Double(y) - 511.5
      maxR2 = max(maxR2, dx * dx + dy * dy)
      if x == 0 || y == 0 || x == 1023 || y == 1023 { edgeMismatch += 1 }
    }
  }
}
if edgeMismatch > 0 { fail("the logo's edge is not plain ivory (\(edgeMismatch) px); the adaptive icon would show a seam") }
let reach = maxR2.squareRoot()  // in logo pixels

// 1. iOS icon: the logo file as it is (already opaque, 1024, ivory ground).
for name in ["icon.png", "splash-icon.png"] {
  let dest = outDir.appendingPathComponent(name)
  try? FileManager.default.removeItem(at: dest)
  try! FileManager.default.copyItem(at: URL(fileURLWithPath: args[1]), to: dest)
  print("copied \(name) (the logo file, byte for byte)")
}

// 2. Android adaptive foreground: 108dp canvas, safe zone = circle of 66dp diameter.
let canvas = 1024.0
let safeRadius = canvas * (33.0 / 108.0) * 0.96  // 4% margin inside the safe circle
let scale = min(1.0, safeRadius / reach)
let side = canvas * scale
let fg = context(1024, opaque: false)
fg.clear(CGRect(x: 0, y: 0, width: 1024, height: 1024))
fg.draw(logo, in: CGRect(x: (canvas - side) / 2, y: (canvas - side) / 2, width: side, height: side))
save(fg.makeImage()!, "adaptive-foreground.png")
print(String(format: "artwork reach %.0f px; foreground scale %.3f", reach, scale))

// 3. Header mark (32 pt): the logo square, scaled.
for (mult, suffix) in [(1, ""), (2, "@2x"), (3, "@3x")] {
  let s = 32 * mult
  let c = context(s, opaque: true)
  c.draw(logo, in: CGRect(x: 0, y: 0, width: s, height: s))
  save(c.makeImage()!, "header-mark\(suffix).png")
}
_ = args[2]  // icon-512.png: kept as an argument so the source of truth is named; not needed today.
