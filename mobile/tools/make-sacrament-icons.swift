// The sacrament medallions (1.5): the owner's nine drawings, each in a round black medallion with a
// thin liturgical-gold ring (#B68D40), for Saved › Sacraments (96 pt) and the line under the
// member's name in Profile (24 pt, the size of the streak line's flame).
//
//   swift -O tools/make-sacrament-icons.swift <owner-sheet.webp> <out dir> [--preview <file.png>]
//
// <owner-sheet.webp> is the owner's 3 x 3 sheet of 2026-12-18: 1254 x 1254, the nine drawings on
// pure black (assets/sacrament-icons/README.md says where it is kept; it is not in the repo).
// Outputs, sRGB palette PNGs (256 colours, dithered), transparent outside the circle:
//   <key>.png <key>@2x.png <key>@3x.png                     96, 192, 288 px: Saved › Sacraments
//   <key>-small.png <key>-small@2x.png <key>-small@3x.png   24, 48, 72 px: Profile
// for baptism, confirmation, eucharist, confession, anointing, matrimony, deacon, priest, bishop.
//   --preview <file>  for a sighted check only, never shipped: every medallion at 96 and at 24 pt on
//                     the app's ivory and charcoal pages, the small ones beside the streak's 🔥.
//
// The sheet is not a fixed grid (the deacon's book reaches 20 px into the row above it), so a plain
// 3 x 3 crop takes in pieces of the neighbours. Each drawing is cut with its own mask instead. The
// ground is the near-black (no channel above 2) that touches the sheet's edge, and every enclosed
// near-black region of 500 px or more (the insides of the rings, the priest's collar). Every other
// connected component belongs to the drawing whose centre is nearest to the component's centroid.
// Everything else in a drawing's square is set to pure black, the medallion's own ground, so each
// drawing keeps its own anti-aliased edge on black, exactly as drawn.
//
// One scale for all nine: a 528 px square of the sheet, centred on each drawing's smallest enclosing
// circle, so the drawings keep their sizes relative to each other. Confirmation's wings (radius 241
// px) are the widest and still stay inside the ring.
//
// The priest is a black cassock drawn on black. Inside its silhouette it is lifted to a dark charcoal
// whose folds still show, and a soft warm light runs along its edge, so that it reads on the black
// medallion at 24 pt as well; its white collar stays as drawn. The other eight are untouched.
//
// Everything is computed on the CPU (the scaling is vImage's Lanczos in linear light, the circle is
// supersampled 8 x 8, the palette is a median cut refined by k-means), so the files come out the
// same on every Mac. The 54 files come to about 400 KB.
import Accelerate
import Compression
import CoreGraphics
import CoreText
import Foundation
import ImageIO
import UniformTypeIdentifiers

// MARK: - Basics

func fail(_ message: String) -> Never {
  FileHandle.standardError.write((message + "\n").data(using: .utf8)!)
  exit(1)
}

let usage = "usage: swift -O tools/make-sacrament-icons.swift <owner-sheet.webp> <out dir> [--preview <file.png>]"
let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!

/// An RGBA8 image (premultiplied when it has alpha), sRGB, rows from the top.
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

func cgImage(_ p: Pixels) -> CGImage {
  var copy = p.data
  return copy.withUnsafeMutableBytes { raw -> CGImage in
    let ctx = CGContext(
      data: raw.baseAddress, width: p.width, height: p.height, bitsPerComponent: 8,
      bytesPerRow: p.width * 4, space: sRGB,
      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    return ctx.makeImage()!
  }
}

func save(_ p: Pixels, to url: URL) {
  guard
    let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)
  else { fail("cannot write \(url.path)") }
  CGImageDestinationAddImage(dest, cgImage(p), nil)
  if !CGImageDestinationFinalize(dest) { fail("cannot write \(url.path)") }
}

// MARK: - Palette PNGs

/// An image of at most 256 colours (straight alpha): a palette PNG with transparency, about a third
/// the bytes of the same image in RGBA, and alike to the eye (the dithering is finer than the eye
/// sees at 2x and 3x).
struct Indexed {
  let width: Int
  let height: Int
  var palette: [[Float]]  // r, g, b, a (0...255)
  var indices: [UInt8]
}

/// Squared distance, green counting most and alpha above all (the circle's edge must stay clean).
func distance(_ a: [Float], _ b: [Float]) -> Float {
  let dr = a[0] - b[0]
  let dg = a[1] - b[1]
  let db = a[2] - b[2]
  let da = a[3] - b[3]
  return 0.30 * dr * dr + 0.59 * dg * dg + 0.11 * db * db + 4 * da * da
}

/// A palette for `p`: transparent, black and the ring's gold exactly, then 253 colours by median cut
/// (the box with the largest spread is halved at its median) refined by k-means; the image is mapped
/// to it with Floyd-Steinberg dithering at 3/4 strength, among the opaque pixels only.
func quantize(_ p: Pixels) -> Indexed {
  let count = p.width * p.height
  var straight = [[Float]](repeating: [0, 0, 0, 0], count: count)
  for i in 0..<count {
    let a = Float(p.data[i * 4 + 3])
    if a == 0 { continue }
    straight[i] = [
      min(255, (Float(p.data[i * 4]) * 255 / a).rounded()),
      min(255, (Float(p.data[i * 4 + 1]) * 255 / a).rounded()),
      min(255, (Float(p.data[i * 4 + 2]) * 255 / a).rounded()),
      a,
    ]
  }
  let pinned: [[Float]] = [[0, 0, 0, 0], [0, 0, 0, 255], [GOLD.0, GOLD.1, GOLD.2, 255]]
  var histogram = [[Float]: Float]()
  for c in straight where !pinned.contains(c) { histogram[c, default: 0] += 1 }
  var colours = histogram.map { (colour: $0.key, weight: $0.value) }
  colours.sort { ($0.colour[0], $0.colour[1], $0.colour[2], $0.colour[3]) < ($1.colour[0], $1.colour[1], $1.colour[2], $1.colour[3]) }

  // Median cut.
  func spread(_ range: Range<Int>) -> (sse: Float, axis: Int) {
    var total: Float = 0
    var sums = [Float](repeating: 0, count: 4)
    var squares = [Float](repeating: 0, count: 4)
    for j in range {
      let (c, w) = colours[j]
      total += w
      for a in 0..<4 {
        sums[a] += c[a] * w
        squares[a] += c[a] * c[a] * w
      }
    }
    let weights: [Float] = [0.30, 0.59, 0.11, 4]
    var best = 0
    var bestValue: Float = -1
    var sse: Float = 0
    for a in 0..<4 {
      let value = (squares[a] - sums[a] * sums[a] / max(total, 1)) * weights[a]
      sse += value
      if value > bestValue {
        bestValue = value
        best = a
      }
    }
    return (sse, best)
  }
  var boxes: [Range<Int>] = colours.isEmpty ? [] : [0..<colours.count]
  while boxes.count < 256 - pinned.count {
    var pick = -1
    var pickSpread: (sse: Float, axis: Int) = (0, 0)
    for (b, box) in boxes.enumerated() where box.count > 1 {
      let s = spread(box)
      if s.sse > pickSpread.sse {
        pickSpread = s
        pick = b
      }
    }
    if pick < 0 { break }
    let box = boxes[pick]
    let axis = pickSpread.axis
    colours[box].sort { $0.colour[axis] < $1.colour[axis] }
    let half = colours[box].reduce(0) { $0 + $1.weight } / 2
    var running: Float = 0
    var cut = box.lowerBound + 1
    for j in box {
      running += colours[j].weight
      if running >= half {
        cut = min(max(j + 1, box.lowerBound + 1), box.upperBound - 1)
        break
      }
    }
    boxes[pick] = box.lowerBound..<cut
    boxes.append(cut..<box.upperBound)
  }
  var palette = pinned
  for box in boxes {
    var mean = [Float](repeating: 0, count: 4)
    var total: Float = 0
    for j in box {
      for a in 0..<4 { mean[a] += colours[j].colour[a] * colours[j].weight }
      total += colours[j].weight
    }
    palette.append(mean.map { ($0 / total).rounded() })
  }

  // K-means, the pinned colours fixed.
  for _ in 0..<5 {
    var sums = [[Float]](repeating: [0, 0, 0, 0], count: palette.count)
    var totals = [Float](repeating: 0, count: palette.count)
    for (c, w) in colours {
      var best = 0
      var bestDistance = Float.infinity
      for (k, entry) in palette.enumerated() {
        let d = distance(c, entry)
        if d < bestDistance {
          bestDistance = d
          best = k
        }
      }
      for a in 0..<4 { sums[best][a] += c[a] * w }
      totals[best] += w
    }
    for k in pinned.count..<palette.count where totals[k] > 0 {
      palette[k] = sums[k].map { ($0 / totals[k]).rounded() }
    }
  }

  // Mapping: transparent stays transparent; the circle's soft edge takes the nearest colour with
  // its alpha; opaque pixels are dithered among the opaque colours.
  let opaque = palette.indices.filter { palette[$0][3] == 255 }
  let nonClear = palette.indices.filter { palette[$0][3] > 0 }
  var indices = [UInt8](repeating: 0, count: count)
  var carry = [[Float]](repeating: [0, 0, 0], count: count)
  let strength: Float = 0.75
  for v in 0..<p.height {
    for u in 0..<p.width {
      let i = v * p.width + u
      let c = straight[i]
      if c[3] == 0 { continue }
      if c[3] < 255 {
        var best = nonClear[0]
        var bestDistance = Float.infinity
        for k in nonClear {
          let d = distance(c, palette[k])
          if d < bestDistance {
            bestDistance = d
            best = k
          }
        }
        indices[i] = UInt8(best)
        continue
      }
      let wanted: [Float] = [
        min(255, max(0, c[0] + carry[i][0])), min(255, max(0, c[1] + carry[i][1])),
        min(255, max(0, c[2] + carry[i][2])), 255,
      ]
      var best = opaque[0]
      var bestDistance = Float.infinity
      for k in opaque {
        let d = distance(wanted, palette[k])
        if d < bestDistance {
          bestDistance = d
          best = k
        }
      }
      indices[i] = UInt8(best)
      let error = (0..<3).map { (wanted[$0] - palette[best][$0]) * strength }
      func pass(_ du: Int, _ dv: Int, _ share: Float) {
        let x = u + du
        let y = v + dv
        if x < 0 || x >= p.width || y >= p.height { return }
        let j = y * p.width + x
        if straight[j][3] < 255 { return }
        for a in 0..<3 { carry[j][a] += error[a] * share }
      }
      pass(1, 0, 7 / 16)
      pass(-1, 1, 3 / 16)
      pass(0, 1, 5 / 16)
      pass(1, 1, 1 / 16)
    }
  }
  return Indexed(width: p.width, height: p.height, palette: palette, indices: indices)
}

let CRC_TABLE: [UInt32] = (0..<256).map { n -> UInt32 in
  var c = UInt32(n)
  for _ in 0..<8 { c = (c & 1) != 0 ? 0xEDB8_8320 ^ (c >> 1) : c >> 1 }
  return c
}

func crc32(_ bytes: [UInt8]) -> UInt32 {
  var c: UInt32 = 0xFFFF_FFFF
  for b in bytes { c = CRC_TABLE[Int((c ^ UInt32(b)) & 0xFF)] ^ (c >> 8) }
  return c ^ 0xFFFF_FFFF
}

func bigEndian(_ v: UInt32) -> [UInt8] {
  [UInt8(v >> 24), UInt8((v >> 16) & 0xFF), UInt8((v >> 8) & 0xFF), UInt8(v & 0xFF)]
}

/// A zlib stream (RFC 1950) around the Compression framework's raw DEFLATE.
func zlib(_ raw: [UInt8]) -> [UInt8] {
  var deflated = [UInt8](repeating: 0, count: raw.count + 4096)
  let size = compression_encode_buffer(&deflated, deflated.count, raw, raw.count, nil, COMPRESSION_ZLIB)
  if size == 0 { fail("cannot compress") }
  var a: UInt32 = 1
  var b: UInt32 = 0
  for byte in raw {
    a = (a + UInt32(byte)) % 65521
    b = (b + a) % 65521
  }
  return [0x78, 0x9C] + deflated[0..<size] + bigEndian((b << 16) | a)
}

func savePalettePNG(_ image: Indexed, to url: URL) {
  // The colours with transparency first, so the tRNS chunk is short.
  let order = image.palette.indices.sorted {
    (image.palette[$0][3] < 255 ? 0 : 1, $0) < (image.palette[$1][3] < 255 ? 0 : 1, $1)
  }
  var newIndex = [UInt8](repeating: 0, count: image.palette.count)
  for (n, old) in order.enumerated() { newIndex[old] = UInt8(n) }
  func chunk(_ type: String, _ data: [UInt8]) -> [UInt8] {
    let body = Array(type.utf8) + data
    return bigEndian(UInt32(data.count)) + body + bigEndian(crc32(body))
  }
  var raw = [UInt8]()
  raw.reserveCapacity((image.width + 1) * image.height)
  for v in 0..<image.height {
    raw.append(0)
    for u in 0..<image.width { raw.append(newIndex[Int(image.indices[v * image.width + u])]) }
  }
  let header =
    bigEndian(UInt32(image.width)) + bigEndian(UInt32(image.height)) + [8, 3, 0, 0, 0]
  let colours = order.flatMap { k in image.palette[k][0..<3].map { UInt8($0) } }
  let alphas = order.map { UInt8(image.palette[$0][3]) }.prefix { $0 < 255 }
  var file: [UInt8] = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]
  file += chunk("IHDR", header)
  file += chunk("PLTE", colours)
  if !alphas.isEmpty { file += chunk("tRNS", Array(alphas)) }
  file += chunk("IDAT", zlib(raw))
  file += chunk("IEND", [])
  do { try Data(file).write(to: url) } catch { fail("cannot write \(url.path)") }
}

func toLinear(_ v: Float) -> Float {
  v <= 0.04045 ? v / 12.92 : powf((v + 0.055) / 1.055, 2.4)
}

func toSRGB(_ v: Float) -> Float {
  let c = min(max(v, 0), 1)
  return c <= 0.0031308 ? c * 12.92 : 1.055 * powf(c, 1 / 2.4) - 0.055
}

// MARK: - Arguments

var args = Array(CommandLine.arguments.dropFirst())
var previewPath: String?
if let i = args.firstIndex(of: "--preview") {
  guard i + 1 < args.count else { fail(usage) }
  previewPath = args[i + 1]
  args.removeSubrange(i...(i + 1))
}
guard args.count == 2 else { fail(usage) }
let sheet = load(args[0])
let outDir = URL(fileURLWithPath: args[1], isDirectory: true)
guard sheet.width == 1254, sheet.height == 1254 else {
  fail("expected the owner's 1254 x 1254 sheet, got \(sheet.width) x \(sheet.height)")
}
do {
  try FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)
} catch { fail("cannot make \(outDir.path)") }

// MARK: - The drawings and their masks

/// A drawing: its file name and the centre of its smallest enclosing circle (sheet px, from the
/// top left). Measured on the sheet; the radii run from 169 (anointing) to 241 (confirmation).
struct Drawing {
  let key: String
  let x: Int
  let y: Int
}

let DRAWINGS = [
  Drawing(key: "baptism", x: 208, y: 207),
  Drawing(key: "confirmation", x: 627, y: 164),
  Drawing(key: "eucharist", x: 1043, y: 202),
  Drawing(key: "confession", x: 209, y: 614),
  Drawing(key: "anointing", x: 606, y: 642),
  Drawing(key: "matrimony", x: 1045, y: 606),
  Drawing(key: "deacon", x: 218, y: 1008),
  Drawing(key: "priest", x: 626, y: 1049),
  Drawing(key: "bishop", x: 1032, y: 1034),
]
/// The side of each drawing's square on the sheet (one scale for all nine).
let SIDE = 528
/// The ground: no channel above this. Enclosed regions this large are ground too.
let GROUND_MAX = 2
let HOLE_MIN = 500

let W = sheet.width
let H = sheet.height
func brightest(_ i: Int) -> Int {
  max(Int(sheet.data[i * 4]), Int(sheet.data[i * 4 + 1]), Int(sheet.data[i * 4 + 2]))
}
func neighbours(_ j: Int, _ visit: (Int) -> Void) {
  let x = j % W
  let y = j / W
  if x < W - 1 { visit(j + 1) }
  if x > 0 { visit(j - 1) }
  if y < H - 1 { visit(j + W) }
  if y > 0 { visit(j - W) }
}

var ground = [Bool](repeating: false, count: W * H)
do {
  var seen = [Bool](repeating: false, count: W * H)
  var queue = [Int]()
  queue.reserveCapacity(W * H)
  for start in 0..<(W * H) where !seen[start] && brightest(start) <= GROUND_MAX {
    queue.removeAll(keepingCapacity: true)
    queue.append(start)
    seen[start] = true
    var head = 0
    var edge = false
    while head < queue.count {
      let j = queue[head]
      head += 1
      let x = j % W
      let y = j / W
      if x == 0 || y == 0 || x == W - 1 || y == H - 1 { edge = true }
      neighbours(j) { n in
        if !seen[n] && brightest(n) <= GROUND_MAX {
          seen[n] = true
          queue.append(n)
        }
      }
    }
    if edge || queue.count >= HOLE_MIN { for j in queue { ground[j] = true } }
  }
}

/// Which drawing each pixel belongs to (-1: the ground).
var owner = [Int8](repeating: -1, count: W * H)
do {
  var seen = [Bool](repeating: false, count: W * H)
  var queue = [Int]()
  queue.reserveCapacity(W * H)
  for start in 0..<(W * H) where !seen[start] && !ground[start] {
    queue.removeAll(keepingCapacity: true)
    queue.append(start)
    seen[start] = true
    var head = 0
    var sx = 0.0
    var sy = 0.0
    while head < queue.count {
      let j = queue[head]
      head += 1
      sx += Double(j % W)
      sy += Double(j / W)
      neighbours(j) { n in
        if !seen[n] && !ground[n] {
          seen[n] = true
          queue.append(n)
        }
      }
    }
    let gx = sx / Double(queue.count)
    let gy = sy / Double(queue.count)
    var best = 0
    var bestDistance = Double.infinity
    for (k, d) in DRAWINGS.enumerated() {
      let distance = hypot(Double(d.x) - gx, Double(d.y) - gy)
      if distance < bestDistance {
        bestDistance = distance
        best = k
      }
    }
    for j in queue { owner[j] = Int8(best) }
  }
}

/// The sheet's sRGB values of a drawing's square (0...255), black where another drawing or the ground is.
func cut(_ k: Int) -> [[Float]] {
  var channels = [[Float]](repeating: [Float](repeating: 0, count: SIDE * SIDE), count: 3)
  let d = DRAWINGS[k]
  let left = d.x - SIDE / 2
  let top = d.y - SIDE / 2
  for v in 0..<SIDE {
    let y = top + v
    if y < 0 || y >= H { continue }
    for u in 0..<SIDE {
      let x = left + u
      if x < 0 || x >= W { continue }
      let i = y * W + x
      if owner[i] != Int8(k) { continue }
      for c in 0..<3 { channels[c][v * SIDE + u] = Float(sheet.data[i * 4 + c]) }
    }
  }
  return channels
}

// MARK: - The priest: a black cassock on black

/// A separable Gaussian blur of a SIDE x SIDE plane (edges extended).
func blur(_ plane: [Float], sigma: Float) -> [Float] {
  let radius = Int((sigma * 3).rounded(.up))
  var kernel = (-radius...radius).map { expf(-Float($0 * $0) / (2 * sigma * sigma)) }
  let sum = kernel.reduce(0, +)
  kernel = kernel.map { $0 / sum }
  var across = [Float](repeating: 0, count: SIDE * SIDE)
  for v in 0..<SIDE {
    for u in 0..<SIDE {
      var acc: Float = 0
      for (o, w) in kernel.enumerated() {
        let x = min(max(u + o - radius, 0), SIDE - 1)
        acc += plane[v * SIDE + x] * w
      }
      across[v * SIDE + u] = acc
    }
  }
  var out = [Float](repeating: 0, count: SIDE * SIDE)
  for v in 0..<SIDE {
    for u in 0..<SIDE {
      var acc: Float = 0
      for (o, w) in kernel.enumerated() {
        let y = min(max(v + o - radius, 0), SIDE - 1)
        acc += across[y * SIDE + u] * w
      }
      out[v * SIDE + u] = acc
    }
  }
  return out
}

/// The pixels within `radius` of a set pixel (a disc).
func grow(_ mask: [Bool], radius: Int) -> [Bool] {
  var out = mask
  let r2 = radius * radius
  for v in 0..<SIDE {
    for u in 0..<SIDE where mask[v * SIDE + u] {
      for dv in -radius...radius {
        let y = v + dv
        if y < 0 || y >= SIDE { continue }
        for du in -radius...radius where du * du + dv * dv <= r2 {
          let x = u + du
          if x >= 0 && x < SIDE { out[y * SIDE + x] = true }
        }
      }
    }
  }
  return out
}

func shrink(_ mask: [Bool], radius: Int) -> [Bool] {
  grow(mask.map { !$0 }, radius: radius).map { !$0 }
}

/// Fills the holes of `mask` smaller than `limit` px (a hole: unset pixels not touching the edge).
func fillHoles(_ mask: [Bool], under limit: Int) -> [Bool] {
  var out = mask
  var seen = mask
  var queue = [Int]()
  for start in 0..<(SIDE * SIDE) where !seen[start] {
    queue.removeAll(keepingCapacity: true)
    queue.append(start)
    seen[start] = true
    var head = 0
    var edge = false
    while head < queue.count {
      let j = queue[head]
      head += 1
      let x = j % SIDE
      let y = j / SIDE
      if x == 0 || y == 0 || x == SIDE - 1 || y == SIDE - 1 { edge = true }
      for n in [x < SIDE - 1 ? j + 1 : -1, x > 0 ? j - 1 : -1, y < SIDE - 1 ? j + SIDE : -1, y > 0 ? j - SIDE : -1]
      where n >= 0 && !seen[n] {
        seen[n] = true
        queue.append(n)
      }
    }
    if !edge && queue.count < limit { for j in queue { out[j] = true } }
  }
  return out
}

/// How the cassock is lifted: its blacks to FLOOR, the rest along a gamma curve (so its folds still
/// show), and a warm light along its edge, strongest along the top (the shoulders and collar), as if
/// lit from above and behind.
let FLOOR: Float = 22
let GAMMA: Float = 0.74
let RIM: [Float] = [104, 92, 72]
let RIM_WIDTH = 4

func liftPriest(_ channels: inout [[Float]]) {
  // The silhouette: wherever the drawing has any light once softened (its darkest folds are as black
  // as the ground, so the drawing's own mask is ragged there), its small holes filled; the collar's
  // opening (about 660 px) stays open.
  var light = [Float](repeating: 0, count: SIDE * SIDE)
  for i in 0..<(SIDE * SIDE) { light[i] = max(channels[0][i], channels[1][i], channels[2][i]) }
  var shape = blur(light, sigma: 4).map { $0 > 2 }
  shape = shrink(grow(shape, radius: 6), radius: 6)
  shape = fillHoles(shape, under: 400)
  let solid = shape.map { $0 ? Float(1) : 0 }
  let weight = blur(solid, sigma: 2.5)
  let inner = blur(shrink(shape, radius: RIM_WIDTH).map { $0 ? Float(1) : 0 }, sigma: 1.5)
  // Which way the edge faces: up (the shoulders) is lit fully, the sides about half, the hem barely.
  let broad = blur(solid, sigma: 4)
  for v in 0..<SIDE {
    for u in 0..<SIDE {
      let i = v * SIDE + u
      let w = weight[i]
      if w <= 0.001 { continue }
      let up = v > 0 ? broad[i - SIDE] : broad[i]
      let down = v < SIDE - 1 ? broad[i + SIDE] : broad[i]
      let left = u > 0 ? broad[i - 1] : broad[i]
      let right = u < SIDE - 1 ? broad[i + 1] : broad[i]
      let gx = right - left
      let gy = down - up
      let length = (gx * gx + gy * gy).squareRoot()
      // The outward normal is against the gradient; its y is negative where the edge faces up.
      let facing = length > 0.0001 ? -gy / length : 0
      let lit = min(1, max(0.1, 0.55 - 0.65 * facing))
      let rim = max(0, w - inner[i]) * lit
      for c in 0..<3 {
        let value = channels[c][i]
        let lifted = FLOOR + (255 - FLOOR) * powf(value / 255, GAMMA)
        channels[c][i] = min(255, value + (lifted - value) * w + RIM[c] * rim)
      }
    }
  }
}

// MARK: - Medallions

let GOLD: (Float, Float, Float) = (0xB6, 0x8D, 0x40)

/// A plane scaled with vImage's Lanczos (high-quality resampling).
func scale(_ plane: [Float], from: Int, to: Int) -> [Float] {
  var src = plane
  var dst = [Float](repeating: 0, count: to * to)
  src.withUnsafeMutableBytes { s in
    dst.withUnsafeMutableBytes { d in
      var bs = vImage_Buffer(
        data: s.baseAddress, height: vImagePixelCount(from), width: vImagePixelCount(from),
        rowBytes: from * 4)
      var bd = vImage_Buffer(
        data: d.baseAddress, height: vImagePixelCount(to), width: vImagePixelCount(to), rowBytes: to * 4)
      let error = vImageScale_PlanarF(&bs, &bd, nil, vImage_Flags(kvImageHighQualityResampling))
      if error != kvImageNoError { fail("vImage could not scale (\(error))") }
    }
  }
  return dst
}

/// The medallion `size` px across: the drawing inside a gold ring `ring` px wide, black beneath it,
/// transparent outside the circle. The circle's edges are supersampled 8 x 8.
func medallion(_ srgbPlate: [[Float]], size: Int, ring: Float) -> Pixels {
  let art = srgbPlate.map { channel in
    scale(channel.map { toLinear($0 / 255) }, from: SIDE, to: size).map { toSRGB($0) * 255 }
  }
  var out = Pixels(width: size, height: size)
  let centre = Float(size) / 2
  let outer = centre
  let inner = centre - ring
  let n = 8
  for v in 0..<size {
    for u in 0..<size {
      var inDisc = 0
      var inArt = 0
      for sv in 0..<n {
        for su in 0..<n {
          let x = Float(u) + (Float(su) + 0.5) / Float(n) - centre
          let y = Float(v) + (Float(sv) + 0.5) / Float(n) - centre
          let d = (x * x + y * y).squareRoot()
          if d <= outer { inDisc += 1 }
          if d <= inner { inArt += 1 }
        }
      }
      let all = Float(n * n)
      let disc = Float(inDisc) / all
      let artCover = Float(inArt) / all
      let ringCover = disc - artCover
      let i = v * size + u
      let gold = [GOLD.0, GOLD.1, GOLD.2]
      for c in 0..<3 {
        let value = art[c][i] * artCover + gold[c] * ringCover
        out.data[i * 4 + c] = UInt8(min(255, max(0, value.rounded())))
      }
      out.data[i * 4 + 3] = UInt8((disc * 255).rounded())
    }
  }
  return out
}

/// The two sizes (pt) and the ring of each (pt).
let SIZES: [(suffix: String, points: Int, ring: Float)] = [("", 96, 1.5), ("-small", 24, 1)]

var total = 0
var written = [String: Pixels]()
for (k, drawing) in DRAWINGS.enumerated() {
  var plate = cut(k)
  if drawing.key == "priest" { liftPriest(&plate) }
  for size in SIZES {
    for density in 1...3 {
      let name = "\(drawing.key)\(size.suffix)\(density == 1 ? "" : "@\(density)x").png"
      let image = medallion(plate, size: size.points * density, ring: size.ring * Float(density))
      let url = outDir.appendingPathComponent(name)
      savePalettePNG(quantize(image), to: url)
      // The preview shows the files as written.
      written[name] = load(url.path)
      let attributes = try? FileManager.default.attributesOfItem(atPath: url.path)
      total += (attributes?[.size] as? NSNumber)?.intValue ?? 0
    }
  }
  print("wrote \(drawing.key)")
}
print("\(written.count) files, \(total) bytes")

// MARK: - Preview (for a sighted check; never shipped)

func previewSheet() -> Pixels {
  let scale = 2
  let gap = 16
  let big = 96
  let small = 24
  let columns = DRAWINGS.count
  let width = (gap + columns * (big + gap)) * scale
  let band = (big + 2 * gap + small + 2 * gap) * scale
  let height = band * 2
  var sheet = Pixels(width: width, height: height)
  sheet.data.withUnsafeMutableBytes { raw in
    let ctx = CGContext(
      data: raw.baseAddress, width: width, height: height, bitsPerComponent: 8,
      bytesPerRow: width * 4, space: sRGB,
      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.interpolationQuality = .none
    let emoji = CTFontCreateWithName("AppleColorEmoji" as CFString, CGFloat(20 * scale), nil)
    let flame = CTLineCreateWithAttributedString(
      CFAttributedStringCreate(nil, "🔥" as CFString, [kCTFontAttributeName: emoji] as CFDictionary)!)
    for (b, paper) in [(0xFB, 0xF8, 0xF1), (0x2E, 0x2E, 0x2E)].enumerated() {
      let bottom = height - (b + 1) * band
      ctx.setFillColor(
        CGColor(srgbRed: CGFloat(paper.0) / 255, green: CGFloat(paper.1) / 255, blue: CGFloat(paper.2) / 255, alpha: 1))
      ctx.fill(CGRect(x: 0, y: bottom, width: width, height: band))
      for (k, d) in DRAWINGS.enumerated() {
        let x = (gap + k * (big + gap)) * scale
        let large = written["\(d.key)@2x.png"]!
        ctx.draw(
          cgImage(large),
          in: CGRect(x: x, y: bottom + (small + 3 * gap) * scale, width: big * scale, height: big * scale))
        let tiny = written["\(d.key)-small@2x.png"]!
        ctx.draw(
          cgImage(tiny),
          in: CGRect(x: (gap + k * (small + 4)) * scale, y: bottom + gap * scale, width: small * scale, height: small * scale))
      }
      ctx.textPosition = CGPoint(x: (gap + columns * (small + 4) + 12) * scale, y: bottom + (gap + 5) * scale)
      CTLineDraw(flame, ctx)
    }
  }
  return sheet
}

if let previewPath = previewPath {
  save(previewSheet(), to: URL(fileURLWithPath: previewPath))
  print("wrote \(previewPath) (for review; not shipped)")
}
