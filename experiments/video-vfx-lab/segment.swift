// Run on a normalized upright clip. The pipe contains width, height and tightly packed masks.
import AVFoundation
import CoreVideo
import Foundation
import Vision

enum MaskError: Error { case noVideo, invalidReader, noPixels, failed }

func segment(_ url: URL) throws {
    let asset = AVURLAsset(url: url)
    guard let track = asset.tracks(withMediaType: .video).first else { throw MaskError.noVideo }
    let reader = try AVAssetReader(asset: asset)
    let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
    ])
    guard reader.canAdd(output) else { throw MaskError.invalidReader }
    reader.add(output)
    guard reader.startReading() else { throw MaskError.invalidReader }
    let request = VNGeneratePersonSegmentationRequest()
    request.qualityLevel = .accurate
    request.outputPixelFormat = kCVPixelFormatType_OneComponent8
    let handler = VNSequenceRequestHandler()
    let pipe = FileHandle.standardOutput
    var dimensions = ""
    while let sample = output.copyNextSampleBuffer() {
        try autoreleasepool {
            guard let frame = CMSampleBufferGetImageBuffer(sample) else { throw MaskError.noPixels }
            try handler.perform([request], on: frame, orientation: .up)
            guard let mask = request.results?.first?.pixelBuffer,
                  CVPixelBufferLockBaseAddress(mask, .readOnly) == kCVReturnSuccess
            else { throw MaskError.noPixels }
            defer { CVPixelBufferUnlockBaseAddress(mask, .readOnly) }
            guard let ptr = CVPixelBufferGetBaseAddress(mask) else { throw MaskError.noPixels }
            let width = CVPixelBufferGetWidth(mask), height = CVPixelBufferGetHeight(mask)
            let stride = CVPixelBufferGetBytesPerRow(mask)
            let header = "\(width) \(height)\n"
            if dimensions.isEmpty {
                dimensions = header
                try pipe.write(contentsOf: Data(header.utf8))
            }
            guard dimensions == header else { throw MaskError.failed }
            var data = Data(capacity: width * height)
            for row in 0..<height {
                data.append(ptr.advanced(by: row * stride).assumingMemoryBound(to: UInt8.self),
                            count: width)
            }
            try pipe.write(contentsOf: data)
        }
    }
    guard reader.status == .completed, !dimensions.isEmpty else { throw MaskError.failed }
}

do {
    guard CommandLine.arguments.count == 2 else { throw MaskError.noVideo }
    try segment(URL(fileURLWithPath: CommandLine.arguments[1]))
} catch {
    FileHandle.standardError.write(Data("Vision could not produce masks: \(error)\n".utf8))
    exit(1)
}
