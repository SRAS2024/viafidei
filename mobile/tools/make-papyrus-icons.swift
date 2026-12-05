// The 1.1 app icon (DESIGN-1.1 §7): the crucifix exactly as before, at exactly the same place
// and size, on ivory papyrus that fades to a warm parchment at a hand-torn edge.
//
//   swift -O tools/make-papyrus-icons.swift <AppIcon-1024.png> <out dir> [--play <file>]
//   swift -O tools/make-papyrus-icons.swift <AppIcon-1024.png> <out dir> --check
//
// <AppIcon-1024.png> is the 1.0 icon (ios/ViaFideiCommandCentre/.../AppIcon-1024.png, byte for
// byte the 1.0 assets/images/icon.png). Outputs (sRGB):
//   icon.png                 1024 opaque: the iOS / App Store icon
//   adaptive-background.png  1024 opaque: Android's background layer (papyrus only)
//   adaptive-foreground.png  1024 RGBA: Android's foreground layer (the crucifix only, inside
//                            the 66 dp safe circle)
//   icon-preview-sheet.png   for review only (gitignored): the icons at home-screen sizes on
//                            light and dark wallpapers with the iOS and Android masks
//   --play <file>            the 512 Play Store icon (icon.png, downscaled; 32-bit PNG)
// --check renders into a temporary folder and compares with the files in <out dir>: within 2
// per channel on every pixel, or it exits 1.
//
// Everything is computed on the CPU: the noise comes from SplitMix64 with fixed seeds, the
// blurs from vImage; no Core Image, no GPU. So the result is the same on every Mac (within the
// check's tolerance).
//
// The crucifix is cut out of the 1.0 icon (its ivory ground is #FBF8F1). The background is the
// ivory connected to the border; the anti-aliased rim keeps exactly the part of each pixel that
// is not ivory (the smallest alpha that rebuilds the pixel on ivory, never less than the
// design's (d - 18) / 72 ramp), so the matte laid back on ivory gives the 1.0 icon again, every
// pixel within 2 per channel; the tool stops if it does not. Everything else is opaque, so
// the crucifix's own pixels are untouched.
import Accelerate
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

// MARK: - Basics

func fail(_ message: String) -> Never {
  FileHandle.standardError.write((message + "\n").data(using: .utf8)!)
  exit(1)
}

let N = 1024
let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!
let IVORY: (Float, Float, Float) = (251, 248, 241)
let PAPYRUS: (Float, Float, Float) = (0xF5, 0xEE, 0xDC)
let PARCHMENT: (Float, Float, Float) = (0xDC, 0xC7, 0x9C)
let MOTTLE_TINT: (Float, Float, Float) = (0xE9, 0xDC, 0xBC)

/// SplitMix64: a small, fixed, portable generator (one seed per layer).
struct SplitMix64 {
  var state: UInt64
  mutating func next() -> UInt64 {
    state &+= 0x9E37_79B9_7F4A_7C15
    var z = state
    z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
    z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
    return z ^ (z >> 31)
  }
  /// Uniform in [-1, 1).
  mutating func signed() -> Float { Float(next() >> 40) / Float(1 << 23) - 1 }
  /// Uniform in [0, 1).
  mutating func unit() -> Float { Float(next() >> 40) / Float(1 << 24) }
}

/// An RGBA8 image (premultiplied when it has alpha), sRGB.
struct Pixels {
  var width: Int
  var height: Int
  var data: [UInt8]
  init(width: Int, height: Int) {
    self.width = width
    self.height = height
    data = [UInt8](repeating: 0, count: width * height * 4)
  }
}

func load(_ path: String) -> Pixels {
  let url = URL(fileURLWithPath: path)
  guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
    let image = CGImageSourceCreateImageAtIndex(src, 0, nil)
  else { fail("cannot read \(path)") }
  var p = Pixels(width: image.width, height: image.height)
  p.data.withUnsafeMutableBytes { raw in
    let ctx = CGContext(
      data: raw.baseAddress, width: image.width, height: image.height, bitsPerComponent: 8,
      bytesPerRow: image.width * 4, space: sRGB,
      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.interpolationQuality = .none
    ctx.draw(image, in: CGRect(x: 0, y: 0, width: image.width, height: image.height))
  }
  return p
}

func cgImage(_ p: Pixels, opaque: Bool) -> CGImage {
  let info = opaque ? CGImageAlphaInfo.noneSkipLast : CGImageAlphaInfo.premultipliedLast
  var copy = p.data
  return copy.withUnsafeMutableBytes { raw -> CGImage in
    let ctx = CGContext(
      data: raw.baseAddress, width: p.width, height: p.height, bitsPerComponent: 8,
      bytesPerRow: p.width * 4, space: sRGB, bitmapInfo: info.rawValue)!
    return ctx.makeImage()!
  }
}

func save(_ p: Pixels, opaque: Bool, to url: URL) {
  guard
    let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)
  else { fail("cannot write \(url.path)") }
  CGImageDestinationAddImage(dest, cgImage(p, opaque: opaque), nil)
  if !CGImageDestinationFinalize(dest) { fail("cannot write \(url.path)") }
}

/// Draws `image` scaled into a new transparent canvas (high-quality resampling, sRGB).
func draw(_ images: [(CGImage, CGRect)], size: Int, opaque: Bool, clip: CGPath? = nil, fill: CGColor? = nil) -> Pixels {
  var out = Pixels(width: size, height: size)
  out.data.withUnsafeMutableBytes { raw in
    let ctx = CGContext(
      data: raw.baseAddress, width: size, height: size, bitsPerComponent: 8,
      bytesPerRow: size * 4, space: sRGB,
      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.interpolationQuality = .high
    if let fill = fill {
      ctx.setFillColor(fill)
      ctx.fill(CGRect(x: 0, y: 0, width: size, height: size))
    }
    if let clip = clip {
      ctx.addPath(clip)
      ctx.clip()
    }
    for (image, rect) in images { ctx.draw(image, in: rect) }
  }
  return out
}

// MARK: - Float fields (one value per pixel)

typealias Field = [Float]

/// Separable Gaussian blur (vImage, edges extended).
func blur(_ field: Field, sigma: Float, width: Int = N, height: Int = N) -> Field {
  if sigma <= 0 { return field }
  let radius = Int((3 * sigma).rounded(.up))
  var kernel = (0...(2 * radius)).map { i -> Float in
    let x = Float(i - radius)
    return exp(-(x * x) / (2 * sigma * sigma))
  }
  let sum = kernel.reduce(0, +)
  kernel = kernel.map { $0 / sum }
  var src = field
  var tmp = Field(repeating: 0, count: width * height)
  var dst = Field(repeating: 0, count: width * height)
  let flags = vImage_Flags(kvImageEdgeExtend)
  src.withUnsafeMutableBufferPointer { s in
    tmp.withUnsafeMutableBufferPointer { t in
      dst.withUnsafeMutableBufferPointer { d in
        var bs = vImage_Buffer(data: s.baseAddress, height: vImagePixelCount(height), width: vImagePixelCount(width), rowBytes: width * 4)
        var bt = vImage_Buffer(data: t.baseAddress, height: vImagePixelCount(height), width: vImagePixelCount(width), rowBytes: width * 4)
        var bd = vImage_Buffer(data: d.baseAddress, height: vImagePixelCount(height), width: vImagePixelCount(width), rowBytes: width * 4)
        // Across, then down.
        _ = vImageConvolve_PlanarF(&bs, &bt, nil, 0, 0, kernel, 1, UInt32(kernel.count), 0, flags)
        _ = vImageConvolve_PlanarF(&bt, &bd, nil, 0, 0, kernel, UInt32(kernel.count), 1, 0, flags)
      }
    }
  }
  return dst
}

/// Scales a field so its largest swing is 1.
func normalized(_ field: Field) -> Field {
  let mean = field.reduce(0, +) / Float(field.count)
  let centred = field.map { $0 - mean }
  let peak = centred.reduce(0) { max($0, abs($1)) }
  return peak > 0 ? centred.map { $0 / peak } : centred
}

/// Seeded noise on a coarse grid (cell `sx` x `sy` pixels), bilinear in between.
func gridNoise(seed: UInt64, sx: Int, sy: Int) -> Field {
  var rng = SplitMix64(state: seed)
  let gw = N / sx + 2
  let gh = N / sy + 2
  let grid = (0..<(gw * gh)).map { _ in rng.signed() }
  var out = Field(repeating: 0, count: N * N)
  for y in 0..<N {
    let fy = Float(y) / Float(sy)
    let y0 = Int(fy)
    let ty = fy - Float(y0)
    for x in 0..<N {
      let fx = Float(x) / Float(sx)
      let x0 = Int(fx)
      let tx = fx - Float(x0)
      let a = grid[y0 * gw + x0], b = grid[y0 * gw + x0 + 1]
      let c = grid[(y0 + 1) * gw + x0], d = grid[(y0 + 1) * gw + x0 + 1]
      out[y * N + x] = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty
    }
  }
  return out
}

/// Thin fibres: `count` nearly straight strokes along x (or y), of random length, thickness and
/// tone (darker or lighter), tapering at both ends; summed into one field, normalized so the
/// strongest fibres reach 1.
func fibres(seed: UInt64, count: Int, horizontal: Bool, minLength: Float, maxLength: Float) -> Field {
  var rng = SplitMix64(state: seed)
  var out = Field(repeating: 0, count: N * N)
  for _ in 0..<count {
    let across = rng.unit() * Float(N)
    let start = rng.unit() * (Float(N) + 200) - 200
    let u = rng.unit()
    let length = minLength + (maxLength - minLength) * u * u
    let width = 0.8 + rng.unit() * 1.6
    let slope = rng.signed() * 0.004
    // Most fibres are a little darker than the sheet; some catch the light.
    let tone: Float = rng.unit() < 0.65 ? -(0.4 + 0.6 * rng.unit()) : 0.3 + 0.5 * rng.unit()
    let reach = width / 2 + 0.5
    var t: Float = 0
    while t < length {
      let along = start + t
      let centre = across + slope * t
      let taper = min(1, min(t, length - t) / (0.15 * length))
      let a = Int(along)
      if a >= 0 && a < N {
        let lo = max(0, Int((centre - reach).rounded(.down)))
        let hi = min(N - 1, Int((centre + reach).rounded(.up)))
        if lo <= hi {
          for c in lo...hi {
            let cover = max(0, 1 - abs(Float(c) + 0.5 - centre) / reach)
            let i = horizontal ? c * N + a : a * N + c
            out[i] += tone * taper * cover
          }
        }
      }
      t += 1
    }
  }
  // The strongest 0.5% of the sheet's fibres reach ±1; nothing goes past 1.5.
  let sorted = out.map { abs($0) }.sorted()
  let scale = max(sorted[Int(Float(sorted.count) * 0.995)], 1e-6)
  return out.map { min(1.5, max(-1.5, $0 / scale)) }
}

/// The strips the sheet is made of: `count` bands across (or down), each a slightly different
/// tone, with a soft darker seam (10-18 px, jittered ±12 px, wavering) where two strips meet.
func strips(seed: UInt64, count: Int, horizontal: Bool) -> (tone: Field, seam: Field) {
  var rng = SplitMix64(state: seed)
  let wobble = normalized(blur(gridNoise(seed: seed ^ 0xABCD, sx: 96, sy: 96), sigma: 16))
  let tones = (0...count).map { _ in rng.signed() }
  let seams = (0..<count).map { k -> (Float, Float) in
    let centre = (Float(k) + 0.5) * Float(N) / Float(count) + rng.signed() * 12
    return (centre, (10 + rng.unit() * 8) / 2)
  }
  var tone = Field(repeating: 0, count: N * N)
  var seam = Field(repeating: 0, count: N * N)
  for y in 0..<N {
    for x in 0..<N {
      let i = y * N + x
      let pos = (horizontal ? Float(y) : Float(x)) + 6 * wobble[i]
      // Seams sit between strips: a strip runs from one seam's centre to the next.
      var strip = 0
      for (k, (centre, half)) in seams.enumerated() {
        if pos > centre { strip = k + 1 }
        if abs(pos - centre) <= half { seam[i] = 1 }
      }
      tone[i] = tones[strip]
    }
  }
  return (blur(tone, sigma: 6), blur(seam, sigma: 6))
}

func smoothstep(_ a: Float, _ b: Float, _ x: Float) -> Float {
  let t = min(1, max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/// The superellipse distance from the centre (n = 5, the icon squircle's shape), 1 at `radius`.
func squircleDistance(_ x: Int, _ y: Int, radius: Float) -> Float {
  let dx = abs((Float(x) + 0.5 - Float(N) / 2) / radius)
  let dy = abs((Float(y) + 0.5 - Float(N) / 2) / radius)
  return pow(pow(dx, 5) + pow(dy, 5), 1.0 / 5.0)
}

// MARK: - The papyrus

struct Papyrus {
  var r = Field(repeating: 0, count: N * N)
  var g = Field(repeating: 0, count: N * N)
  var b = Field(repeating: 0, count: N * N)
  var deckle = Field(repeating: 0, count: N * N)
}

/// Ivory papyrus at 1024 (before its edge fade): long fibres across over fainter ones down
/// (the two crossed layers of a real sheet), the strips and their seams, a gentle mottling
/// toward a warmer tone, and a fine grain.
func papyrus() -> Papyrus {
  let across = blur(fibres(seed: 0x5EED_0001, count: 2200, horizontal: true, minLength: 90, maxLength: 760), sigma: 0.6)
  let down = blur(fibres(seed: 0x5EED_0002, count: 700, horizontal: false, minLength: 60, maxLength: 420), sigma: 0.6)
  let rows = strips(seed: 0x5EED_0003, count: 7, horizontal: true)
  let columns = strips(seed: 0x5EED_0004, count: 5, horizontal: false)
  let mottle = normalized(blur(gridNoise(seed: 0x5EED_0005, sx: 64, sy: 64), sigma: 40))
  var rng = SplitMix64(state: 0x5EED_0006)
  let grain = (0..<(N * N)).map { _ in rng.signed() }
  // The edge's irregular line: slow noise, with a finer ripple of torn fibres on it.
  let slow = normalized(blur(gridNoise(seed: 0x5EED_0007, sx: 48, sy: 48), sigma: 12))
  let ripple = normalized(blur(gridNoise(seed: 0x5EED_0008, sx: 12, sy: 12), sigma: 2.5))

  var p = Papyrus()
  p.deckle = normalized(zip(slow, ripple).map { $0 + 0.35 * $1 })
  let tint = (MOTTLE_TINT.0 / PAPYRUS.0, MOTTLE_TINT.1 / PAPYRUS.1, MOTTLE_TINT.2 / PAPYRUS.2)
  for i in 0..<(N * N) {
    // Luminance: fibres ±4% across and ±2% down; each strip ±1%; seams 4% and 2.5% darker;
    // mottling ±3%; grain ±1.5%.
    let lum =
      (1 + 0.04 * across[i]) * (1 + 0.02 * down[i])
      * (1 + 0.01 * rows.tone[i]) * (1 + 0.006 * columns.tone[i])
      * (1 - 0.04 * rows.seam[i]) * (1 - 0.025 * columns.seam[i])
      * (1 - 0.03 * mottle[i]) * (1 + 0.015 * grain[i])
    // Where the mottling darkens, it also warms toward #E9DCBC (a multiply).
    let warm = 0.5 * max(0, mottle[i])
    p.r[i] = PAPYRUS.0 * lum * (1 - warm + warm * tint.0)
    p.g[i] = PAPYRUS.1 * lum * (1 - warm + warm * tint.1)
    p.b[i] = PAPYRUS.2 * lum * (1 - warm + warm * tint.2)
  }
  return p
}

/// The papyrus with its edge fade to parchment. iOS: over the outer ~18% of the squircle, a
/// last 3% a little darker. Android: over the visible window (the outer 38% of the 72 dp
/// mask's half-width), deepening past it to the canvas edge for the launcher's parallax.
func fadedPapyrus(_ p: Papyrus, android: Bool) -> Pixels {
  var out = Pixels(width: N, height: N)
  let visible = Float(N) * (36.0 / 108.0)
  for y in 0..<N {
    for x in 0..<N {
      let i = y * N + x
      var mixAmount: Float
      var darken: Float = 0
      if android {
        let s = squircleDistance(x, y, radius: visible) + 0.035 * p.deckle[i]
        mixAmount = 0.55 * smoothstep(0.62, 1.0, s) + 0.20 * smoothstep(1.0, 1.5, s)
      } else {
        let s = squircleDistance(x, y, radius: Float(N) / 2) + 0.035 * p.deckle[i]
        let t = smoothstep(0.80, 1.0, s)
        mixAmount = 0.55 * t
        if t > 0.97 { darken = 0.06 * (t - 0.97) / 0.03 }
      }
      let r = (p.r[i] * (1 - mixAmount) + PARCHMENT.0 * mixAmount) * (1 - darken)
      let g = (p.g[i] * (1 - mixAmount) + PARCHMENT.1 * mixAmount) * (1 - darken)
      let b = (p.b[i] * (1 - mixAmount) + PARCHMENT.2 * mixAmount) * (1 - darken)
      out.data[i * 4] = UInt8(min(255, max(0, r.rounded())))
      out.data[i * 4 + 1] = UInt8(min(255, max(0, g.rounded())))
      out.data[i * 4 + 2] = UInt8(min(255, max(0, b.rounded())))
      out.data[i * 4 + 3] = 255
    }
  }
  return out
}

// MARK: - The crucifix, cut out of the 1.0 icon

/// The smallest alpha that rebuilds `p` from some colour laid on ivory.
func minimalAlpha(_ p: (Float, Float, Float)) -> Float {
  func one(_ v: Float, _ iv: Float) -> Float {
    if v < iv { return (iv - v) / iv }
    if v > iv { return (v - iv) / (255 - iv) }
    return 0
  }
  return max(one(p.0, IVORY.0), one(p.1, IVORY.1), one(p.2, IVORY.2))
}

/// The matte (premultiplied RGBA) and how far its farthest visible pixel reaches.
func matte(_ icon: Pixels) -> (Pixels, Float) {
  guard icon.width == N, icon.height == N else { fail("expected the 1024 x 1024 1.0 icon") }
  let px = { (i: Int) -> (Float, Float, Float) in
    (Float(icon.data[i * 4]), Float(icon.data[i * 4 + 1]), Float(icon.data[i * 4 + 2]))
  }
  let diff = { (i: Int) -> Float in
    let p = px(i)
    return abs(p.0 - IVORY.0) + abs(p.1 - IVORY.1) + abs(p.2 - IVORY.2)
  }
  // The background: ivory (within 18) reached from the border, 4 neighbours at a time.
  var background = [Bool](repeating: false, count: N * N)
  var stack: [Int] = []
  for k in 0..<N { stack += [k, (N - 1) * N + k, k * N, k * N + N - 1] }
  while let i = stack.popLast() {
    if background[i] || diff(i) > 18 { continue }
    background[i] = true
    let x = i % N, y = i / N
    if x > 0 { stack.append(i - 1) }
    if x < N - 1 { stack.append(i + 1) }
    if y > 0 { stack.append(i - N) }
    if y < N - 1 { stack.append(i + N) }
  }
  // The rim: pixels within 2 px of the background.
  var near = [Bool](repeating: false, count: N * N)
  for y in 0..<N {
    for x in 0..<N where background[y * N + x] {
      for dy in -2...2 {
        for dx in -2...2 {
          let xx = x + dx, yy = y + dy
          if xx >= 0, yy >= 0, xx < N, yy < N { near[yy * N + xx] = true }
        }
      }
    }
  }
  var out = Pixels(width: N, height: N)
  var reach: Float = 0
  for i in 0..<(N * N) {
    let p = px(i)
    var alpha: Float
    if background[i] {
      let plainIvory =
        abs(p.0 - IVORY.0) <= 2 && abs(p.1 - IVORY.1) <= 2 && abs(p.2 - IVORY.2) <= 2
      alpha = plainIvory ? 0 : minimalAlpha(p)
    } else if near[i] && diff(i) <= 90 {
      alpha = max((diff(i) - 18) / 72, minimalAlpha(p))
    } else {
      alpha = 1
    }
    // Stored as 8 bits, rounded up so the colour below stays in range.
    let a8 = min(255, (alpha * 255).rounded(.up))
    let a = a8 / 255
    if a8 > 0 {
      let c = [p.0, p.1, p.2].enumerated().map { (k, v) -> Float in
        let iv = [IVORY.0, IVORY.1, IVORY.2][k]
        return min(255, max(0, (v - (1 - a) * iv) / a))
      }
      // Premultiplied, as the canvas keeps it.
      out.data[i * 4] = UInt8((c[0] * a).rounded())
      out.data[i * 4 + 1] = UInt8((c[1] * a).rounded())
      out.data[i * 4 + 2] = UInt8((c[2] * a).rounded())
      out.data[i * 4 + 3] = UInt8(a8)
      let dx = Float(i % N) + 0.5 - Float(N) / 2
      let dy = Float(i / N) + 0.5 - Float(N) / 2
      reach = max(reach, (dx * dx + dy * dy).squareRoot())
    }
  }
  // The self-check: the matte laid back on ivory is the 1.0 icon.
  var worst: Float = 0
  for i in 0..<(N * N) {
    let a = Float(out.data[i * 4 + 3]) / 255
    let p = px(i)
    for (k, v) in [p.0, p.1, p.2].enumerated() {
      let iv = [IVORY.0, IVORY.1, IVORY.2][k]
      let back = Float(out.data[i * 4 + k]) + (1 - a) * iv
      worst = max(worst, abs(back.rounded() - v))
    }
  }
  if worst > 2 { fail("matte self-check failed: the crucifix on ivory differs by \(worst) from the 1.0 icon") }
  print(String(format: "matte: crucifix reaches %.0f px from the centre; on ivory it is the 1.0 icon within %.0f", reach, worst))
  return (out, reach)
}

/// `top` (premultiplied) over `bottom` (opaque), pixel for pixel.
func over(_ top: Pixels, _ bottom: Pixels) -> Pixels {
  var out = bottom
  for i in 0..<(N * N) {
    let a = Float(top.data[i * 4 + 3]) / 255
    if a == 0 { continue }
    for k in 0..<3 {
      let v = Float(top.data[i * 4 + k]) + (1 - a) * Float(bottom.data[i * 4 + k])
      out.data[i * 4 + k] = UInt8(min(255, max(0, v.rounded())))
    }
    out.data[i * 4 + 3] = 255
  }
  return out
}

// MARK: - The preview sheet (for a sighted check; never shipped)

func squirclePath(_ rect: CGRect) -> CGPath {
  // The iOS icon mask, close enough for a review sheet: a continuous-corner rounded square.
  let path = CGMutablePath()
  let steps = 360
  for s in 0...steps {
    let th = Double(s) / Double(steps) * 2 * Double.pi
    let c = cos(th), sn = sin(th)
    let x = copysign(pow(abs(c), 2.0 / 5.0), c)
    let y = copysign(pow(abs(sn), 2.0 / 5.0), sn)
    let pt = CGPoint(x: rect.midX + x * rect.width / 2, y: rect.midY + y * rect.height / 2)
    if s == 0 { path.move(to: pt) } else { path.addLine(to: pt) }
  }
  path.closeSubpath()
  return path
}

func previewSheet(icon: Pixels, background: Pixels, foreground: Pixels) -> Pixels {
  let iosImage = cgImage(icon, opaque: true)
  // Android: the layers together, then the 72 dp window of the 108 dp canvas.
  let layered = over(foreground, background)
  let window = cgImage(layered, opaque: true).cropping(
    to: CGRect(x: N / 6, y: N / 6, width: N * 2 / 3, height: N * 2 / 3))!
  let sizes: [Int] = [512, 180, 120, 87, 60, 40]
  let gap = 24
  let width = sizes.reduce(gap) { $0 + $1 + gap }
  let rowHeight = sizes[0] + gap
  let rows: [(CGImage, Bool, String)] = [
    (iosImage, false, "ios"), (iosImage, true, "ios"),
    (window, false, "circle"), (window, true, "circle"),
    (window, false, "squircle"), (window, true, "squircle"),
  ]
  let height = rows.count * rowHeight + gap
  var out = Pixels(width: width, height: height)
  out.data.withUnsafeMutableBytes { raw in
    let ctx = CGContext(
      data: raw.baseAddress, width: width, height: height, bitsPerComponent: 8,
      bytesPerRow: width * 4, space: sRGB, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.interpolationQuality = .high
    for (r, row) in rows.enumerated() {
      let (image, dark, mask) = row
      let top = height - (r + 1) * rowHeight
      ctx.setFillColor(dark ? CGColor(srgbRed: 0.11, green: 0.11, blue: 0.12, alpha: 1) : CGColor(srgbRed: 0.95, green: 0.95, blue: 0.97, alpha: 1))
      ctx.fill(CGRect(x: 0, y: top, width: width, height: rowHeight))
      var x = gap
      for size in sizes {
        let rect = CGRect(x: x, y: top + (rowHeight - size) / 2, width: size, height: size)
        ctx.saveGState()
        if mask == "circle" {
          ctx.addEllipse(in: rect)
        } else {
          ctx.addPath(squirclePath(rect))
        }
        ctx.clip()
        ctx.draw(image, in: rect)
        ctx.restoreGState()
        x += size + gap
      }
    }
  }
  return out
}

// MARK: - Main

let args = Array(CommandLine.arguments.dropFirst())
guard args.count >= 2 else {
  fail("usage: make-papyrus-icons.swift <AppIcon-1024.png> <out dir> [--play <file>] [--check]")
}
let check = args.contains("--check")
var playPath: String? = nil
if let at = args.firstIndex(of: "--play"), at + 1 < args.count { playPath = args[at + 1] }
let outDir = URL(fileURLWithPath: args[1], isDirectory: true)

let source = load(args[0])
let (cut, reach) = matte(source)
let sheet = papyrus()
let iosPaper = fadedPapyrus(sheet, android: false)
let androidPaper = fadedPapyrus(sheet, android: true)

// iOS: the crucifix over the papyrus at its own place and size (nothing is scaled).
let icon = over(cut, iosPaper)

// Android foreground: the crucifix alone, scaled (as 1.0) to sit inside the 66 dp safe circle.
let safeRadius = Float(N) * (33.0 / 108.0)
let scale = min(1, safeRadius * 0.96 / reach)
let side = CGFloat(Float(N) * scale)
let offset = (CGFloat(N) - side) / 2
let foreground = draw([(cgImage(cut, opaque: false), CGRect(x: offset, y: offset, width: side, height: side))], size: N, opaque: false)
var outside = 0
for i in 0..<(N * N) where foreground.data[i * 4 + 3] > 0 {
  let dx = Float(i % N) + 0.5 - Float(N) / 2
  let dy = Float(i / N) + 0.5 - Float(N) / 2
  if (dx * dx + dy * dy).squareRoot() > safeRadius { outside += 1 }
}
if outside > 0 { fail("\(outside) foreground pixels lie outside the 66 dp safe circle") }
print(String(format: "foreground: scale %.3f, every pixel inside the safe circle (radius %.0f px)", scale, safeRadius))

let outputs: [(String, Pixels, Bool)] = [
  ("icon.png", icon, true),
  ("adaptive-background.png", androidPaper, true),
  ("adaptive-foreground.png", foreground, false),
]

if check {
  var bad = 0
  for (name, image, _) in outputs {
    let committed = load(outDir.appendingPathComponent(name).path)
    var worst = 0
    if committed.width != image.width || committed.height != image.height {
      worst = 255
    } else {
      for i in 0..<image.data.count { worst = max(worst, abs(Int(image.data[i]) - Int(committed.data[i]))) }
    }
    if worst > 2 {
      bad += 1
      print("differs: \(name) (by up to \(worst))")
    } else {
      print("same: \(name) (within \(worst))")
    }
  }
  if bad > 0 { fail("\(bad) icon file(s) differ: run npm run icons:papyrus") }
  print("papyrus icons match")
  exit(0)
}

try? FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)
for (name, image, opaque) in outputs {
  save(image, opaque: opaque, to: outDir.appendingPathComponent(name))
  print("wrote \(name)")
}
save(previewSheet(icon: icon, background: androidPaper, foreground: foreground), opaque: true, to: outDir.appendingPathComponent("icon-preview-sheet.png"))
print("wrote icon-preview-sheet.png (for review; not shipped)")
if let playPath = playPath {
  // Play's 512 icon: icon.png downscaled (vImage's Lanczos); Play applies its own mask.
  var src = icon.data
  var dst = [UInt8](repeating: 0, count: 512 * 512 * 4)
  src.withUnsafeMutableBytes { s in
    dst.withUnsafeMutableBytes { d in
      var bs = vImage_Buffer(data: s.baseAddress, height: vImagePixelCount(N), width: vImagePixelCount(N), rowBytes: N * 4)
      var bd = vImage_Buffer(data: d.baseAddress, height: 512, width: 512, rowBytes: 512 * 4)
      _ = vImageScale_ARGB8888(&bs, &bd, nil, vImage_Flags(kvImageHighQualityResampling))
    }
  }
  var play = Pixels(width: 512, height: 512)
  play.data = dst
  // Play asks for a 32-bit PNG: RGBA, every pixel opaque.
  save(play, opaque: false, to: URL(fileURLWithPath: playPath))
  print("wrote \(playPath)")
}
