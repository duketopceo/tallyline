import Foundation

/// One bundled font file and the name the system registers it under.
public struct BrandFontFace: Sendable, Equatable {
    public let postScriptName: String
    public let fileName: String
    /// CSS-style weight, matching the type tokens (400, 500, 600).
    public let weight: Int
}

/// The brand fonts bundled in the app and widget (KTD11). Pure data so the
/// registration tests run on Linux. Views never read this directly: they go
/// through `TLFont` in `TallylineDesign/Kit`.
public enum BrandFonts {
    public static let uiFamily = "Atkinson Hyperlegible Next"
    public static let monoFamily = "Commit Mono"

    public static let uiRegular = BrandFontFace(postScriptName: "AtkinsonHyperlegibleNext-Regular", fileName: "AtkinsonHyperlegibleNext-Regular.ttf", weight: 400)
    public static let uiMedium = BrandFontFace(postScriptName: "AtkinsonHyperlegibleNext-Medium", fileName: "AtkinsonHyperlegibleNext-Medium.ttf", weight: 500)
    public static let uiSemiBold = BrandFontFace(postScriptName: "AtkinsonHyperlegibleNext-SemiBold", fileName: "AtkinsonHyperlegibleNext-SemiBold.ttf", weight: 600)
    public static let monoRegular = BrandFontFace(postScriptName: "CommitMono-Regular", fileName: "CommitMono-Regular.ttf", weight: 400)

    public static let all: [BrandFontFace] = [uiRegular, uiMedium, uiSemiBold, monoRegular]

    /// Licence texts that ship beside the fonts (OFL 1.1 requires them).
    public static let licenceFiles: [String] = ["AtkinsonHyperlegibleNext-OFL.txt", "CommitMono-OFL.txt"]

    /// The UI face closest to a token weight.
    public static func ui(weight: Int) -> BrandFontFace {
        switch weight {
        case ..<450: uiRegular
        case 450..<550: uiMedium
        default: uiSemiBold
        }
    }
}
