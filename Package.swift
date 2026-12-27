// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "BotAvatarKit",
    platforms: [.iOS(.v16), .macOS(.v14)],
    products: [
        .library(name: "BotAvatarKit", targets: ["BotAvatarKit"]),
    ],
    targets: [
        .target(
            name: "BotAvatarKit",
            path: "packages/swift/Sources/BotAvatarKit",
            resources: [.process("Resources/engine.js")]
        ),
        .testTarget(
            name: "BotAvatarKitTests",
            dependencies: ["BotAvatarKit"],
            path: "packages/swift/Tests/BotAvatarKitTests"
        ),
    ]
)
