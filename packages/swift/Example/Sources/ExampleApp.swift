import BotAvatarKit
import SwiftUI

@main
struct ExampleApp: App {
    var body: some Scene {
        WindowGroup { ContentView() }
    }
}

/// `-shape cat -state love -page states` opens the app on what a screenshot needs.
private func argument(_ name: String) -> String? { UserDefaults.standard.string(forKey: name) }

struct ContentView: View {
    enum Page: String, CaseIterable { case states, gallery }

    @State private var page = Page(rawValue: argument("page") ?? "") ?? .states
    @State private var shape = AvatarShape(named: argument("shape") ?? "") ?? .cat
    @State private var state = AvatarState(rawValue: argument("state") ?? "") ?? .idle
    @State private var happy = false

    var body: some View {
        VStack(spacing: 0) {
            Picker("Page", selection: $page) {
                ForEach(Page.allCases, id: \.self) { Text($0.rawValue.capitalized) }
            }
            .pickerStyle(.segmented)
            .labelsHidden()
            .padding()
            switch page {
            case .states: StatesPage(shape: shape, state: $state, happy: $happy)
            case .gallery: GalleryPage(selected: $shape, state: state, happy: happy) { page = .states }
            }
        }
        #if os(macOS)
        .frame(minWidth: 420, minHeight: 720)
        #endif
        .task {
            // `-cycle YES` steps through every state, for a recording or a soak test.
            guard UserDefaults.standard.bool(forKey: "cycle") else { return }
            for next in AvatarState.allCases {
                state = next
                try? await Task.sleep(for: .milliseconds(900))
            }
        }
    }
}

struct StatesPage: View {
    let shape: AvatarShape
    @Binding var state: AvatarState
    @Binding var happy: Bool
    @State private var look: CGPoint?

    var body: some View {
        BotAvatar(shape, state: state, mood: happy ? .happy : .neutral, size: 190, lookAt: look)
            .padding(50)
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0, coordinateSpace: .local)
                    .onChanged { look = CGPoint(x: min(max(($0.location.x - 145) / 145, -1), 1), y: min(max(($0.location.y - 145) / 145, -1), 1)) }
                    .onEnded { _ in look = nil }
            )
        Toggle("Happy", isOn: $happy).fixedSize()
        ScrollViewReader { scroll in
            ScrollView {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 98), spacing: 8)], spacing: 8) {
                    ForEach(AvatarState.groups, id: \.name) { group in
                        Section {
                            ForEach(group.states, id: \.self) { item in
                                Button { state = item } label: {
                                    Text(item.rawValue.capitalized)
                                        .font(.callout)
                                        .lineLimit(1)
                                        .minimumScaleFactor(0.7)
                                        .frame(maxWidth: .infinity)
                                        .padding(.vertical, 8)
                                        .background(item == state ? AnyShapeStyle(.tint) : AnyShapeStyle(.quaternary), in: Capsule())
                                        .foregroundStyle(item == state ? AnyShapeStyle(.white) : AnyShapeStyle(.primary))
                                }
                                .buttonStyle(.plain)
                                .id(item)
                            }
                        } header: {
                            Text(group.name.capitalized).font(.headline).frame(maxWidth: .infinity, alignment: .leading).padding(.top, 8)
                        }
                    }
                }
                .padding()
            }
            .onAppear { scroll.scrollTo(state, anchor: .center) }
        }
    }
}

struct GalleryPage: View {
    @Binding var selected: AvatarShape
    let state: AvatarState
    let happy: Bool
    let open: () -> Void

    var body: some View {
        ScrollView {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 88), spacing: 12)], spacing: 20) {
                ForEach(AvatarShape.all) { shape in
                    Button {
                        selected = shape
                        open()
                    } label: {
                        VStack(spacing: 6) {
                            BotAvatar(shape, state: state, mood: happy ? .happy : .neutral, size: 64, label: "")
                            Text(shape.name).font(.caption).lineLimit(1)
                        }
                        .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding()
        }
    }
}
