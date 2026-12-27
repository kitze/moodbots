import XCTest
@testable import BotAvatarKit

final class BotAvatarKitTests: XCTestCase {
    private let lane = Lane.stills

    private func still(_ json: String) throws -> Frame {
        try lane.queue.sync { try lane.engine.still(json: json) }
    }

    private func options(_ shape: AvatarShape, _ state: AvatarState = .idle, size: Double = 96, reduced: Bool = false) -> EngineOptions {
        EngineOptions(shape: shape, state: state, mood: .neutral, color: "#1f7cf2", eyeColor: nil, depth: 6, size: size, look: nil, view: nil, reducedMotion: reduced)
    }

    func testEveryShapeDraws() throws {
        XCTAssertGreaterThan(AvatarShape.all.count, 70)
        for shape in AvatarShape.all {
            let frame = try still(options(shape).json(time: 1))
            XCTAssertGreaterThan(frame.shapes.count, 3, shape.id)
            XCTAssertTrue(frame.bounds.intersects(CGRect(x: 0, y: 0, width: 100, height: 100)), shape.id)
        }
    }

    func testEveryStateDrawsAndStaysNearItsBox() throws {
        XCTAssertEqual(AvatarState.allCases.count, 64)
        XCTAssertEqual(AvatarState.groups.flatMap(\.states).count, 64)
        for state in AvatarState.allCases {
            for shape in [AvatarShape.cat, .ghost, .plane] {
                let frame = try still(options(shape, state).json(time: 2.5))
                XCTAssertFalse(frame.shapes.isEmpty, state.rawValue)
                XCTAssertTrue(CGRect(x: -45, y: -45, width: 190, height: 190).contains(frame.bounds), "\(state) \(shape.id) \(frame.bounds)")
            }
        }
    }

    func testAChangeOfStateEasesAndSettles() throws {
        try lane.queue.sync {
            let engine = lane.engine
            let id = try engine.configure(id: 0, options(.cat))
            defer { engine.destroy(id: id) }
            _ = try engine.frame(id: id, now: 10, time: 1)
            XCTAssertEqual(try engine.configure(id: id, options(.cat, .love)), id)
            let first = try engine.frame(id: id, now: 10.016, time: 1.016)
            let middle = try engine.frame(id: id, now: 10.2, time: 1.2)
            let last = try engine.frame(id: id, now: 11, time: 2)
            XCTAssertTrue(first.more && middle.more && last.more)
            XCTAssertGreaterThan(last.shapes.count, first.shapes.count)
        }
    }

    func testReducedMotionStops() throws {
        try lane.queue.sync {
            let engine = lane.engine
            let id = try engine.configure(id: 0, options(.cat, .dancing, reduced: true))
            defer { engine.destroy(id: id) }
            let frame = try engine.frame(id: id, now: 10, time: 1)
            XCTAssertFalse(frame.more)
            let later = try engine.frame(id: id, now: 12, time: 3)
            XCTAssertFalse(later.more)
            XCTAssertEqual(frame.motion, later.motion)
        }
    }

    /// A calm avatar's bitmap is kept and moved, and moved it is where a new one would be.
    func testACalmAvatarReusesItsBitmap() throws {
        try lane.queue.sync {
            let engine = lane.engine
            let id = try engine.configure(id: 0, options(.cat, size: 64))
            defer { engine.destroy(id: id) }
            var kept: Frame?, reused = 0
            for i in 0..<120 {
                let time = Double(i) / 30, frame = try engine.frame(id: id, now: time, time: time)
                if !frame.reuse { kept = frame; continue }
                reused += 1
                XCTAssertTrue(frame.shapes.isEmpty)
                let box = try XCTUnwrap(kept).bounds.applying(frame.motion), fresh = try engine.still(json: options(.cat, size: 64).json(time: time)).bounds
                for (a, b) in [(box.minX, fresh.minX), (box.minY, fresh.minY), (box.maxX, fresh.maxX), (box.maxY, fresh.maxY)] { XCTAssertEqual(a, b, accuracy: 3) }
            }
            XCTAssertGreaterThan(reused, 60)
            XCTAssertLessThan(reused, 120)
            // New options always draw anew.
            _ = try engine.configure(id: id, options(.cat, size: 65))
            XCTAssertFalse(try engine.frame(id: id, now: 5, time: 4).reuse)
        }
    }

    func testCustomDefinitionsAndMistakes() throws {
        let square = AvatarDefinition(id: "tile", name: "Tile", path: "M20 20L80 20L80 80L20 80Z", eyes: .init(x: 50, y: 45, spacing: 16))
        XCTAssertFalse(try still(options(AvatarShape(square)).json(time: 0)).shapes.isEmpty)
        let json = Data(#"{"version":1,"id":"tile","name":"Tile","body":{"path":"M20 20L80 20L80 80L20 80Z"},"eyes":{"x":50,"y":45,"spacing":16,"scale":1}}"#.utf8)
        XCTAssertEqual(try AvatarDefinition(json: json), square)
        XCTAssertThrowsError(try still(options("no-such-avatar").json(time: 0))) { XCTAssertTrue($0.localizedDescription.contains("no-such-avatar")) }
        let open = AvatarDefinition(id: "bad", name: "Bad", path: "nonsense", eyes: .init(x: 50, y: 45, spacing: 16))
        XCTAssertThrowsError(try still(options(AvatarShape(open)).json(time: 0)))
        // A mistake leaves the engine working.
        XCTAssertFalse(try still(options(.cat).json(time: 0)).shapes.isEmpty)
        XCTAssertNil(AvatarShape(named: "no-such-avatar"))
        XCTAssertEqual(AvatarShape(named: "piggy-bank"), .piggyBank)
    }

    func testFramesSkipWhatTheyDoNotKnow() {
        // A header, an operation from the future, then a pill for an eye.
        var numbers: [Double] = [0, 1, 1, 0, 0, 1, 0, 0, 0xff0000, 0x00ff00]
        numbers += [99, 10, 1, 0, 0, 1, 0, 0, 5, 5]
        numbers += [3, 13, 1, 0, 0, 1, 0, 0, 10, 20, 4, 8, 2]
        numbers[0] = Double(numbers.count)
        var outlines: [Outline?] = []
        let frame = Frame(numbers: numbers, fresh: "", outlines: &outlines)
        XCTAssertEqual(frame.shapes.count, 1)
        XCTAssertEqual(frame.bounds, CGRect(x: 10, y: 20, width: 4, height: 8))
    }

    func testAReusedSlotKeepsEachShapesOwnOutline() {
        var numbers: [Double] = [0, 0, 1, 0, 0, 1, 0, 0, 0, 0]
        for slot in [-1.0, 0, -1] { numbers += [1, 9, 1, 0, 0, 1, 0, 0, slot] }
        numbers[0] = Double(numbers.count)
        var outlines: [Outline?] = []
        let frame = Frame(numbers: numbers, fresh: "M0 0L1 0L1 1Z\nM0 0L9 0L9 9Z", outlines: &outlines)
        XCTAssertEqual(frame.shapes.map(\.outline.box.width), [1, 1, 9])
    }

    func testPaths() {
        func box(_ d: String) -> CGRect { PathReader.read(Substring(d)).boundingBoxOfPath }
        func assertBox(_ d: String, _ expected: CGRect, line: UInt = #line) {
            let b = box(d)
            for (a, e) in [(b.minX, expected.minX), (b.minY, expected.minY), (b.maxX, expected.maxX), (b.maxY, expected.maxY)] { XCTAssertEqual(a, e, accuracy: 0.01, d, line: line) }
        }
        assertBox("M5 0A5 5 0 1 1 -5 0A5 5 0 1 1 5 0Z", CGRect(x: -5, y: -5, width: 10, height: 10))
        // The upper half of a circle, then the lower one: which side an arc bulges to.
        assertBox("M-5 0A5 5 0 0 1 5 0Z", CGRect(x: -5, y: -5, width: 10, height: 5))
        assertBox("M-5 0A5 5 0 0 0 5 0Z", CGRect(x: -5, y: 0, width: 10, height: 5))
        assertBox("m1,1h2v3H1z m10-1.5e0l.5.5", CGRect(x: 1, y: -0.5, width: 10.5, height: 4.5))
        assertBox("M0 0q5 10 10 0t10 0", CGRect(x: 0, y: -5, width: 20, height: 10))
        XCTAssertTrue(box("").isNull)
        XCTAssertTrue(box("L5 5").isNull)
    }

    func testPictures() throws {
        let image = try AvatarOptions(.cat).image(size: 100, scale: 2)
        XCTAssertEqual(image.width, 320)
        XCTAssertEqual(AvatarColor(PlatformColor(red: 1, green: 0.5, blue: 0, alpha: 1)).hex, "#ff8000")
    }

    func testALongFirstFrameHoldsBackOnlyChanges() {
        lane.queue.sync {
            let jobs = [AvatarShape.dragon, .octopus, .butterfly].map { Clock.Job(handle: Clock.Handle(), options: options($0), scale: 1) }
            let engine = Engine()
            func kinds(_ jobs: [Clock.Job]) -> [Bool] {
                Clock.draw(jobs, on: engine, now: 1).map { if case .drawn(let drawn) = $0 { return drawn.image != nil } else { return false } }
            }
            let first = kinds(jobs)
            XCTAssertTrue(first[0])
            // Whatever waited is taken in later batches, and avatars already known are drawn in each.
            for _ in 0..<3 { _ = kinds(jobs) }
            XCTAssertEqual(kinds(jobs), [true, true, true])
        }
    }

    /// What a view shows, through its layers, against the picture of the same moment: right way up,
    /// in place, and moved right when the bitmap is an older one.
    @MainActor
    func testAViewShowsThePicture() throws {
        for state in [AvatarState.idle, .cheering] {
            var options = AvatarOptions(.cat)
            options.state = state
            let side = 200, view = BotAvatarView(options), engine = Engine()
            view.frame = CGRect(x: 0, y: 0, width: side, height: side)
            let handle = Clock.Handle(), given = options.engine(size: 200, reducedMotion: false)
            var time = 0.0
            for i in 0..<3 {
                time = Clock.start + 3 + Double(i) / 30
                let job = Clock.Job(handle: handle, options: i == 0 ? given : nil, scale: 2)
                guard case .drawn(let drawn) = Clock.draw([job], on: engine, now: time)[0] else { return XCTFail("postponed") }
                view.show(drawn, at: time)
            }
            func pixels(_ paint: (CGContext) -> Void) -> [UInt8] {
                var bytes = [UInt8](repeating: 0, count: side * side * 4)
                bytes.withUnsafeMutableBytes {
                    paint(CGContext(data: $0.baseAddress, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side * 4, space: Frame.colorSpace, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!)
                }
                return bytes
            }
            #if canImport(UIKit)
            let layer = view.layer
            #else
            let layer = try XCTUnwrap(view.layer)
            layer.isGeometryFlipped = true // AppKit does this for a flipped view once it is in a window.
            #endif
            let shown = pixels { context in
                context.translateBy(x: 0, y: CGFloat(side))
                context.scaleBy(x: 1, y: -1)
                layer.render(in: context)
            }
            let picture = try options.image(size: 200, scale: 1, margin: 0, time: time - Clock.start)
            let expected = pixels { $0.draw(picture, in: CGRect(x: 0, y: 0, width: side, height: side)) }
            var off = 0
            for i in stride(from: 0, to: shown.count, by: 4) where (0..<4).contains(where: { abs(Int(shown[i + $0]) - Int(expected[i + $0])) > 96 }) { off += 1 }
            XCTAssertLessThan(off, side * side / 200, state.rawValue)
        }
    }

    /// Time per frame at a few loads. Printed, not asserted: it depends on the machine.
    func testTiming() throws {
        for (state, size) in [(AvatarState.idle, 96.0), (.furious, 96), (.celebrating, 96), (.done, 96), (.idle, 256), (.celebrating, 256)] {
            try lane.queue.sync {
                let engine = lane.engine
                let ids = try AvatarShape.all.prefix(12).map { try engine.configure(id: 0, options($0, state, size: size)) }
                for id in ids { _ = try engine.frame(id: id, now: 0, time: 0) }
                var frames: [Frame] = []
                let start = CFAbsoluteTimeGetCurrent()
                for i in 1...40 { for id in ids { frames.append(try engine.frame(id: id, now: Double(i) / 60, time: Double(i) / 60)) } }
                let worked = CFAbsoluteTimeGetCurrent()
                for frame in frames where !frame.reuse { _ = frame.image(covering: frame.bounds, scale: size / 100 * 3) }
                let drawn = CFAbsoluteTimeGetCurrent()
                let n = Double(frames.count)
                print(String(format: "TIMING %@ %.0fpt@3x: engine %.3f ms, drawing %.3f ms", state.rawValue, size, (worked - start) / n * 1000, (drawn - worked) / n * 1000))
                ids.forEach { engine.destroy(id: $0) }
            }
        }
    }

    /// Time per frame while one state turns into another, the first time in an engine and later on.
    func testChangeTiming() throws {
        try lane.queue.sync {
            for (from, to) in [(AvatarState.idle, AvatarState.thinking), (.celebrating, .furious)] {
                let engine = Engine()
                var runs: [[Double]] = []
                for _ in 0..<6 {
                    let id = try engine.configure(id: 0, options(.cat, from))
                    defer { engine.destroy(id: id) }
                    for i in 0..<10 { _ = try engine.frame(id: id, now: Double(i) / 60, time: 3 + Double(i) / 60) }
                    _ = try engine.configure(id: id, options(.cat, to))
                    runs.append(try (10..<44).map { i in
                        let start = CFAbsoluteTimeGetCurrent(), frame = try engine.frame(id: id, now: Double(i) / 60, time: 3 + Double(i) / 60)
                        _ = frame.reuse ? nil : frame.image(covering: frame.bounds, scale: 96.0 / 100 * 3)
                        return (CFAbsoluteTimeGetCurrent() - start) * 1000
                    })
                }
                let median = { (values: [Double]) in values.sorted()[values.count / 2] }
                print(String(format: "TIMING %@ to %@ 96pt@3x, engine and drawing: first run median %.2f ms, longest %.2f ms; later median %.2f ms, longest %.2f ms",
                    from.rawValue, to.rawValue, median(runs[0]), runs[0].max()!, median(runs[1...].flatMap { $0 }), runs[1...].flatMap { $0 }.max()!))
            }
        }
    }

    /// Draws the moments of tools/parity into BOT_AVATAR_PARITY, for comparing with the web's.
    func testParityPictures() throws {
        guard let folder = ProcessInfo.processInfo.environment["BOT_AVATAR_PARITY"] else { throw XCTSkip("BOT_AVATAR_PARITY is not set") }
        let url = URL(fileURLWithPath: folder)
        let cases = try JSONSerialization.jsonObject(with: Data(contentsOf: url.appendingPathComponent("cases.json"))) as? [[String: Any]] ?? []
        let side = 320, area = CGRect(x: -30, y: -30, width: 160, height: 160)
        var pixels = Data()
        for item in cases {
            let json = String(decoding: try JSONSerialization.data(withJSONObject: item["options"]!), as: UTF8.self)
            let picture = try XCTUnwrap(still(json).image(covering: area, scale: CGFloat(side) / 160))
            var bytes = [UInt8](repeating: 255, count: side * side * 4)
            bytes.withUnsafeMutableBytes { raw in
                let context = CGContext(data: raw.baseAddress, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side * 4, space: Frame.colorSpace, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
                context.draw(picture.image, in: CGRect(x: 0, y: 0, width: side, height: side))
            }
            pixels.append(contentsOf: bytes)
        }
        try pixels.write(to: url.appendingPathComponent("swift.rgba"))
    }
}
