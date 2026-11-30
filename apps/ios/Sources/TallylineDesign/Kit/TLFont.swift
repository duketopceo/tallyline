#if os(iOS)
import OSLog
import SwiftUI
import TallylineCore
import UIKit

/// Text styles from DESIGN.md "Type scale and Dynamic Type". Views pick a style;
/// they never write a face or a size.
public enum TLTextStyle: CaseIterable, Sendable {
    case display, headline, title, bodyLg, body, bodyStrong, button, caption, micro, mono, monoSm
}

/// Resolves a text style to a bundled face and a token size, bound to a system
/// text style with `relativeTo:` so Dynamic Type scales it (KTD11, R7).
public enum TLFont {
    private struct Spec {
        let face: BrandFontFace
        let size: Double
        let relativeTo: Font.TextStyle
        let isMono: Bool
    }

    /// The phone is read at arm's length, so body is the web `title` step (15),
    /// two points above the web body. Every other style keeps its web size.
    private static let phoneBody = SilverLiningType.title.size

    /// `micro` is bound to `.caption`, not `.caption2`: the Dynamic Type audit
    /// reports any font bound to `.caption2` as only partially scaling (it sits
    /// at 11 pt across the smallest categories), while `.caption` passes.
    private static func spec(_ style: TLTextStyle) -> Spec {
        switch style {
        case .display: Spec(face: BrandFonts.uiSemiBold, size: SilverLiningType.size2xl.size, relativeTo: .title2, isMono: false)
        case .headline: Spec(face: BrandFonts.uiSemiBold, size: SilverLiningType.headline.size, relativeTo: .headline, isMono: false)
        case .title: Spec(face: BrandFonts.uiMedium, size: SilverLiningType.title.size, relativeTo: .subheadline, isMono: false)
        case .bodyLg, .body: Spec(face: BrandFonts.uiRegular, size: phoneBody, relativeTo: .body, isMono: false)
        case .bodyStrong, .button: Spec(face: BrandFonts.uiMedium, size: phoneBody, relativeTo: .body, isMono: false)
        case .caption: Spec(face: BrandFonts.uiRegular, size: SilverLiningType.xs.size, relativeTo: .caption, isMono: false)
        case .micro: Spec(face: BrandFonts.uiMedium, size: SilverLiningType.micro.size, relativeTo: .caption, isMono: false)
        case .mono: Spec(face: BrandFonts.monoRegular, size: SilverLiningType.body.size, relativeTo: .footnote, isMono: true)
        case .monoSm: Spec(face: BrandFonts.monoRegular, size: SilverLiningType.xs.size, relativeTo: .caption, isMono: true)
        }
    }

    private static let logger = Logger(subsystem: "app.tallyline.ios", category: "fonts")
    private static let warned = OSAllocatedUnfairLock(initialState: Set<String>())

    /// The registered PostScript name for a style, or nil when the bundled face
    /// did not load. The UI test reads this to prove the fonts are registered.
    public static func resolvedName(_ style: TLTextStyle) -> String? {
        let spec = spec(style)
        return UIFont(name: spec.face.postScriptName, size: spec.size)?.fontName
    }

    /// The font for a style. A face that failed to load falls back to the
    /// system face and logs once per face.
    public static func font(_ style: TLTextStyle) -> Font {
        fonts[style, default: .body]
    }

    /// Resolved once: `font(_:)` runs on every render of every kit view.
    private static let fonts: [TLTextStyle: Font] = Dictionary(uniqueKeysWithValues: TLTextStyle.allCases.map { ($0, resolve($0)) })

    private static func resolve(_ style: TLTextStyle) -> Font {
        let spec = spec(style)
        guard UIFont(name: spec.face.postScriptName, size: spec.size) != nil else {
            let first = warned.withLock { $0.insert(spec.face.postScriptName).inserted }
            if first { logger.error("Bundled font \(spec.face.postScriptName, privacy: .public) did not load; using the system face") }
            return .system(spec.relativeTo, design: spec.isMono ? .monospaced : .default).weight(spec.face.weight >= 600 ? .semibold : (spec.face.weight >= 500 ? .medium : .regular))
        }
        return .custom(spec.face.postScriptName, size: spec.size, relativeTo: spec.relativeTo)
    }
}

public extension Font {
    /// A Silver Lining text style: `Text("Hi").font(.tl(.body))`.
    static func tl(_ style: TLTextStyle) -> Font { TLFont.font(style) }
}
#endif
