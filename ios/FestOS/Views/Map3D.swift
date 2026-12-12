import SwiftUI
import SceneKit

/// Harta 3D, construită procedural în SceneKit: fără modele de descărcat, ușoară pe telefon.
/// Solul e chiar terenul 2D randat ca textură; scenele au ecrane cu artistul live, lumini colorate și public animat.
struct Map3DView: UIViewRepresentable {
    @Environment(FestStore.self) private var store
    var onStage: (Stage) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(onStage: onStage) }

    func makeUIView(context: Context) -> SCNView {
        let v = SCNView()
        v.backgroundColor = UIColor(Theme.ink)
        v.antialiasingMode = .multisampling2X
        v.preferredFramesPerSecond = 60
        v.allowsCameraControl = true
        v.defaultCameraController.interactionMode = .orbitTurntable
        v.defaultCameraController.maximumVerticalAngle = 80
        v.defaultCameraController.minimumVerticalAngle = 12
        v.scene = context.coordinator.build(store: store)
        v.pointOfView = context.coordinator.cameraNode
        v.isPlaying = true
        v.addGestureRecognizer(UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.tap(_:))))
        context.coordinator.view = v
        return v
    }
    func updateUIView(_ v: SCNView, context: Context) { context.coordinator.refresh(store: store) }

    @MainActor final class Coordinator: NSObject {
        let onStage: (Stage) -> Void
        weak var view: SCNView?
        let cameraNode = SCNNode()
        var screens: [String: (SCNMaterial, String?)] = [:]
        var crowds: [String: SCNNode] = [:]
        init(onStage: @escaping (Stage) -> Void) { self.onStage = onStage }

        func build(store: FestStore) -> SCNScene {
            let scene = SCNScene()
            scene.background.contents = UIColor(Theme.ink)
            scene.fogStartDistance = 120; scene.fogEndDistance = 260; scene.fogColor = UIColor(Theme.ink)
            let S: Float = 0.1

            // camera
            cameraNode.camera = SCNCamera(); cameraNode.camera?.zFar = 600; cameraNode.camera?.fieldOfView = 48
            cameraNode.position = SCNVector3(50, 105, 190)
            cameraNode.look(at: SCNVector3(48, 0, 72))
            scene.rootNode.addChildNode(cameraNode)

            // lumini: ambientală + lună
            let amb = SCNNode(); amb.light = SCNLight(); amb.light?.type = .ambient; amb.light?.color = UIColor(red: 0.55, green: 0.5, blue: 0.95, alpha: 1); amb.light?.intensity = 520
            scene.rootNode.addChildNode(amb)
            let moon = SCNNode(); moon.light = SCNLight(); moon.light?.type = .directional; moon.light?.intensity = 650; moon.light?.color = UIColor(red: 0.75, green: 0.8, blue: 1, alpha: 1)
            moon.eulerAngles = SCNVector3(-1.0, -0.6, 0); scene.rootNode.addChildNode(moon)

            // sol = terenul 2D ca textură
            let r = ImageRenderer(content: TerrainCanvas())
            r.scale = 1.4
            let ground = SCNNode(geometry: SCNPlane(width: 100, height: 140))
            ground.geometry?.firstMaterial?.diffuse.contents = r.uiImage
            ground.geometry?.firstMaterial?.lightingModel = .lambert
            ground.eulerAngles.x = -.pi / 2
            ground.position = SCNVector3(50, 0, 70)
            scene.rootNode.addChildNode(ground)
            // marea continuă dincolo de hartă
            let sea = SCNNode(geometry: SCNPlane(width: 200, height: 260))
            sea.geometry?.firstMaterial?.diffuse.contents = UIColor(red: 0.03, green: 0.09, blue: 0.24, alpha: 1)
            sea.eulerAngles.x = -.pi / 2; sea.position = SCNVector3(195, -0.05, 70)
            scene.rootNode.addChildNode(sea)

            // copaci
            let tree = SCNCone(topRadius: 0, bottomRadius: 1.4, height: 4); tree.firstMaterial?.diffuse.contents = UIColor(red: 0.12, green: 0.35, blue: 0.32, alpha: 1)
            for p in MapGeo.trees { let n = SCNNode(geometry: tree); n.position = SCNVector3(Float(p.x) * S, 2, Float(p.y) * S); scene.rootNode.addChildNode(n) }

            // POI ca stâlpi luminoși
            for p in FestData.pois {
                let pole = SCNNode(geometry: SCNCylinder(radius: 0.12, height: 2.4)); pole.geometry?.firstMaterial?.diffuse.contents = UIColor(white: 0.3, alpha: 1)
                pole.position = SCNVector3(Float(p.x) * S, 1.2, Float(p.y) * S); scene.rootNode.addChildNode(pole)
                let orb = SCNNode(geometry: SCNSphere(radius: 0.55)); orb.geometry?.firstMaterial?.emission.contents = UIColor(p.type.color); orb.geometry?.firstMaterial?.diffuse.contents = UIColor.black
                orb.position = SCNVector3(Float(p.x) * S, 2.7, Float(p.y) * S); scene.rootNode.addChildNode(orb)
            }

            // scene
            for s in FestData.stages {
                let g = SCNNode(); g.name = "stage:\(s.id)"
                g.position = SCNVector3(Float(s.x) * S, 0, Float(s.y) * S)
                g.eulerAngles.y = Float(.pi / 2 - s.facing * .pi / 180)
                let col = UIColor(s.color)
                let dark = SCNMaterial(); dark.diffuse.contents = UIColor(red: 0.22, green: 0.2, blue: 0.4, alpha: 1)
                func box(_ w: CGFloat, _ h: CGFloat, _ l: CGFloat, _ pos: SCNVector3, _ m: SCNMaterial) { let b = SCNBox(width: w, height: h, length: l, chamferRadius: 0.05); b.materials = [m]; let n = SCNNode(geometry: b); n.position = pos; g.addChildNode(n) }
                box(13, 1.2, 6, SCNVector3(0, 0.6, -1), dark)
                let glow = SCNMaterial(); glow.emission.contents = col; glow.diffuse.contents = UIColor.black
                box(13.2, 0.25, 0.25, SCNVector3(0, 1.25, 2), glow)
                box(14, 0.5, 6.6, SCNVector3(0, 9.2, -1.1), dark)
                box(14, 0.18, 0.18, SCNVector3(0, 9, 2.2), glow)
                for x: Float in [-6.4, 6.4] { box(0.4, 9, 0.4, SCNVector3(x, 4.5, 1.6), dark); box(0.4, 9, 0.4, SCNVector3(x, 4.5, -3.8), dark) }
                for x: Float in [-8, 8] { box(1.4, 5, 1.4, SCNVector3(x, 2.5, 1), dark) }
                // ecranul cu artistul
                let screen = SCNNode(geometry: SCNPlane(width: 7, height: 5))
                let sm = SCNMaterial(); sm.lightingModel = .constant; screen.geometry?.materials = [sm]
                screen.position = SCNVector3(0, 5, -3.6); g.addChildNode(screen)
                screens[s.id] = (sm, nil)
                // fascicule (con transparent, additive)
                for (i, x) in [Float(-5), -2, 2, 5].enumerated() {
                    let cone = SCNCone(topRadius: 0.1, bottomRadius: 2.2, height: 22)
                    let m = SCNMaterial(); m.lightingModel = .constant; m.diffuse.contents = (i % 2 == 0 ? UIColor.white : col).withAlphaComponent(0.12)
                    m.blendMode = .add; m.writesToDepthBuffer = false; m.isDoubleSided = true
                    cone.materials = [m]
                    let pivot = SCNNode(); pivot.position = SCNVector3(x, 9, 1.8)
                    let b = SCNNode(geometry: cone); b.position = SCNVector3(0, -11, 0); pivot.addChildNode(b)
                    pivot.eulerAngles.x = 0.9
                    let sway = SCNAction.sequence([.rotateTo(x: 0.65, y: 0, z: CGFloat(0.5), duration: 2.2 + Double(i) * 0.3), .rotateTo(x: 1.0, y: 0, z: CGFloat(-0.5), duration: 2.2 + Double(i) * 0.3)])
                    sway.timingMode = .easeInEaseOut
                    pivot.runAction(.repeatForever(sway)); g.addChildNode(pivot)
                }
                // lumină reală colorată
                let light = SCNNode(); light.light = SCNLight(); light.light?.type = .omni; light.light?.color = col; light.light?.intensity = 900; light.light?.attenuationEndDistance = 40
                light.position = SCNVector3(0, 7, 6); g.addChildNode(light)
                let flicker = SCNAction.customAction(duration: 0.5) { n, t in n.light?.intensity = 700 + 400 * abs(sin(CGFloat(t) * 12 + CGFloat(s.x))) }
                light.runAction(.repeatForever(flicker))
                // publicul: capsule clonate și unite într-un singur nod (un singur draw call)
                let crowd = SCNNode()
                let person = SCNCapsule(capRadius: 0.16, height: 0.9)
                let pm = SCNMaterial(); pm.diffuse.contents = UIColor(white: 0.75, alpha: 1); person.materials = [pm]
                let n = Int(Double(160 + s.capacity / 120) * store.crowd(s.id))
                for _ in 0..<n {
                    let rr = sqrt(Float.random(in: 0...1)), th = Float.random(in: 0...(2 * .pi))
                    let pn = SCNNode(geometry: person); pn.position = SCNVector3(cos(th) * rr * 6.5, 0.45, 9 + sin(th) * rr * 8.5)
                    crowd.addChildNode(pn)
                }
                let flat = crowd.flattenedClone()
                let jump = SCNAction.sequence([.moveBy(x: 0, y: 0.22, z: 0, duration: 0.24), .moveBy(x: 0, y: -0.22, z: 0, duration: 0.24)])
                flat.runAction(.repeatForever(jump))
                g.addChildNode(flat); crowds[s.id] = flat
                // zonă de tap generoasă
                let hit = SCNNode(geometry: SCNBox(width: 16, height: 11, length: 12, chamferRadius: 0))
                hit.geometry?.firstMaterial?.transparency = 0; hit.position = SCNVector3(0, 5, 0); hit.name = "stage:\(s.id)"
                g.addChildNode(hit)
                scene.rootNode.addChildNode(g)
            }
            refresh(store: store)
            return scene
        }

        func refresh(store: FestStore) {
            for s in FestData.stages {
                guard let entry = screens[s.id] else { continue }
                let (mat, last) = entry
                let a = store.playing(s.id).map { store.artist($0.artist) }
                guard a?.id != last else { continue }
                if let a {
                    let r = ImageRenderer(content: PortraitView(artist: a).frame(width: 280, height: 200))
                    r.scale = 1
                    mat.emission.contents = r.uiImage
                    mat.diffuse.contents = r.uiImage
                } else { mat.diffuse.contents = UIColor(s.color2) }
                screens[s.id] = (mat, a?.id)
            }
        }

        @objc func tap(_ g: UITapGestureRecognizer) {
            guard let v = view else { return }
            let hits = v.hitTest(g.location(in: v), options: [.searchMode: SCNHitTestSearchMode.all.rawValue])
            for h in hits {
                var n: SCNNode? = h.node
                while let cur = n, !(cur.name?.hasPrefix("stage:") ?? false) { n = cur.parent }
                if let id = n?.name?.replacingOccurrences(of: "stage:", with: ""), let s = FestData.stages.first(where: { $0.id == id }) {
                    UIImpactFeedbackGenerator(style: .light).impactOccurred()
                    onStage(s); return
                }
            }
        }
    }
}
