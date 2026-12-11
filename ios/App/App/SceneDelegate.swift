import UIKit
import WebKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = MishkatViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

/**
 The app's one screen: Capacitor's, with what Mishkāt adds to it — the iPhone
 counterpart of Shell.java and Pages.java in the Android app.

 The pages. Every page of the site is a folder with an index.html in it, and
 Capacitor, made for single-page apps, answers any address without a file
 extension with the home page. `MishkatRouter` answers each with its own.

 The status bar. Its words are light over the dark lights (evening, night) and
 dark over the paper ones (dawn, day). The page says which light it is in
 whenever it changes, through a message handler a small script sets up.
 */
class MishkatViewController: CAPBridgeViewController {

    private var paper = false

    override func router() -> Router {
        return MishkatRouter()
    }

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        // The evening's ground, for the moment before the first page is drawn.
        let evening = UIColor(red: 0x26 / 255.0, green: 0x1C / 255.0, blue: 0x0F / 255.0, alpha: 1)
        view.backgroundColor = evening
        webView?.isOpaque = false
        webView?.backgroundColor = evening
        webView?.scrollView.backgroundColor = evening

        let controller = webView?.configuration.userContentController
        controller?.add(LightListener(self), name: "mishkatLight")
        controller?.addUserScript(WKUserScript(source: MishkatViewController.watchLight, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
    }

    override var preferredStatusBarStyle: UIStatusBarStyle {
        return paper ? .darkContent : .lightContent
    }

    fileprivate func light(_ name: String) {
        let isPaper = name == "day" || name == "dawn"
        if isPaper == paper { return }
        paper = isPaper
        setNeedsStatusBarAppearanceUpdate()
    }

    /** Tells the app the light the page is in, now and whenever it changes. */
    private static let watchLight = """
    (function () {
      var root = document.documentElement;
      function say() {
        try { window.webkit.messageHandlers.mishkatLight.postMessage(root.dataset.theme || 'evening'); } catch (e) {}
      }
      new MutationObserver(say).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
      say();
    })();
    """
}

/** Held by the web view, which would otherwise hold the screen and never let it go. */
private final class LightListener: NSObject, WKScriptMessageHandler {
    weak var screen: MishkatViewController?

    init(_ screen: MishkatViewController) {
        self.screen = screen
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let name = message.body as? String else { return }
        DispatchQueue.main.async { self.screen?.light(name) }
    }
}

/** A page's folder answered with its index.html; a page that is not there with the site's 404. */
struct MishkatRouter: Router {
    var basePath: String = ""

    func route(for path: String) -> String {
        if !URL(fileURLWithPath: path).pathExtension.isEmpty {
            return basePath + path
        }
        let folder = path.hasSuffix("/") ? path : path + "/"
        let page = basePath + folder + "index.html"
        if FileManager.default.fileExists(atPath: page) {
            return page
        }
        let missing = basePath + "/404.html"
        return FileManager.default.fileExists(atPath: missing) ? missing : basePath + "/index.html"
    }
}
