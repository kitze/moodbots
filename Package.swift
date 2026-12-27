// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "Moodbots",
    platforms: [.iOS(.v16), .macOS(.v14)],
    products: [
        .library(name: "Moodbots", targets: ["Moodbots"]),
    ],
    targets: [
        .target(
            name: "Moodbots",
            path: "packages/swift/Sources/Moodbots",
            resources: [.process("Resources/engine.js")]
        ),
        .testTarget(
            name: "MoodbotsTests",
            dependencies: ["Moodbots"],
            path: "packages/swift/Tests/MoodbotsTests"
        ),
    ]
)
