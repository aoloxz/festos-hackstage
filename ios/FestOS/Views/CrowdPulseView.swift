import SwiftUI
import Charts

/// CrowdPulse: afinitatea publicului pe gen muzical, din prezența anonimă la scene.
struct CrowdPulseView: View {
    @Environment(FestStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var sim: String?

    private var genres: [(String, Double)] {
        var by: [String: Double] = [:]
        let t = store.now
        for s in FestData.schedule where s.start < t {
            let mid = min(t, (s.start + s.end) / 2)
            let v = store.crowd(s.stage, at: mid) * Double(store.stage(s.stage).capacity) * min(1, (t - s.start) / (s.end - s.start))
            by[store.artist(s.artist).genre, default: 0] += v
        }
        let total = by.values.reduce(0, +)
        return by.map { ($0.key, total > 0 ? $0.value / total : 0) }.sorted { $0.1 > $1.1 }
    }

    var body: some View {
        let g = genres
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text("Din prezența anonimă la scene, AI-ul vede ce gen ține publicul cel mai mult în fața scenei. Festivalul anunță artiștii potriviți mai devreme și vinde bilete din primul anunț.").foregroundStyle(Theme.mute)
                VStack(alignment: .leading, spacing: 10) {
                    Text("Afinitate pe gen muzical (azi)").font(Theme.display(16))
                    Chart(g, id: \.0) { item in
                        BarMark(x: .value("Pondere", item.1 * 100), y: .value("Gen", item.0))
                            .foregroundStyle(.white.opacity(0.9)).cornerRadius(5)
                            .annotation(position: .trailing) { Text("\(Int(item.1 * 100))%").font(Theme.display(11)).foregroundStyle(.white) }
                    }
                    .chartXAxis(.hidden)
                    .frame(height: CGFloat(g.count) * 30)
                }.card()
                VStack(alignment: .leading, spacing: 10) {
                    Text("Aglomerare pe scene și ore").font(Theme.display(16))
                    Grid(horizontalSpacing: 3, verticalSpacing: 3) {
                        GridRow { Text(""); ForEach(17..<29, id: \.self) { h in Text("\(h % 24)").font(.system(size: 9)).foregroundStyle(Theme.mute) } }
                        ForEach(FestData.stages) { s in
                            GridRow {
                                Text(s.name).font(.system(size: 10)).foregroundStyle(Theme.mute).frame(width: 70, alignment: .leading)
                                ForEach(17..<29, id: \.self) { h in
                                    RoundedRectangle(cornerRadius: 4).fill(s.color.opacity(0.15 + store.crowd(s.id, at: Double(h * 60 + 30)) * 0.85)).aspectRatio(1, contentMode: .fit)
                                }
                            }
                        }
                    }
                }.card()
                VStack(alignment: .leading, spacing: 8) {
                    Text("Recomandare pentru 2028").font(Theme.display(16))
                    Text("Publicul stă cel mai mult la **\(g.first?.0 ?? "hip-hop")**. Un headliner \(g.first?.0 ?? "") anunțat primul ar aduce, estimat, **+\(18 + g.count)%** bilete early-bird în prima săptămână.")
                }
                .padding(16).background(Theme.magenta.opacity(0.08), in: RoundedRectangle(cornerRadius: 18)).overlay(RoundedRectangle(cornerRadius: 18).stroke(Theme.magenta.opacity(0.45)))
                VStack(alignment: .leading, spacing: 10) {
                    Text("Simulează un anunț").font(Theme.display(16))
                    ScrollView(.horizontal) { HStack { ForEach(FestData.genres.prefix(8), id: \.self) { gen in
                        Button(gen) { withAnimation { sim = gen } }.font(.system(size: 13, weight: .semibold)).padding(.horizontal, 12).frame(height: 32)
                            .background(sim == gen ? Theme.violet.opacity(0.5) : .white.opacity(0.06), in: Capsule())
                    } } }.scrollIndicators(.hidden)
                    if let sim {
                        let share = g.first { $0.0 == sim }?.1 ?? 0
                        Text("Un headliner **\(sim)**: ~**\(Int(6 + share * 70))%** mai multe bilete în prima săptămână; \(Int(8 + share * 40))% din cumpărători estimați din afara țării.").transition(.opacity)
                    }
                }.card()
                Text("Date agregate și anonime, doar de la cine a acceptat CrowdPulse. Nicio poziție individuală nu ajunge la organizator.").font(.system(size: 12)).foregroundStyle(Theme.mute)
            }.padding(18)
        }
        .navigationTitle("CrowdPulse")
        .toolbar { Button("Gata") { dismiss() } }
        .preferredColorScheme(.dark)
    }
}
