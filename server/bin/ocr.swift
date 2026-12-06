import Foundation
import Vision
import AppKit

guard CommandLine.arguments.count > 1 else {
    fputs("Usage: ocr <image_path>\n", stderr)
    exit(1)
}

let imagePath = CommandLine.arguments[1]
let url = URL(fileURLWithPath: imagePath)

guard let nsImage = NSImage(contentsOf: url),
      let cgImage = nsImage.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
    fputs("Failed to load image\n", stderr)
    exit(1)
}

struct OcrItem: Codable {
    let text: String
    let x: Double
    let y: Double
    let w: Double
    let h: Double
}

let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.recognitionLanguages = ["zh-Hans", "en-US"]
request.usesLanguageCorrection = true

let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
do {
    try handler.perform([request])
    let observations = request.results ?? []
    var items: [OcrItem] = []
    for obs in observations {
        if let top = obs.topCandidates(1).first {
            let box = obs.boundingBox
            items.append(OcrItem(
                text: top.string,
                x: Double(box.origin.x),
                y: Double(box.origin.y),
                w: Double(box.size.width),
                h: Double(box.size.height)
            ))
        }
    }
    // Sort top-to-bottom (higher y is higher in Vision coordinates), then left-to-right
    items.sort {
        if abs($0.y - $1.y) > 0.015 {
            return $0.y > $1.y
        }
        return $0.x < $1.x
    }
    let encoder = JSONEncoder()
    let data = try encoder.encode(items)
    if let jsonStr = String(data: data, encoding: .utf8) {
        print(jsonStr)
    }
} catch {
    fputs("OCR failed: \(error)\n", stderr)
    exit(1)
}
