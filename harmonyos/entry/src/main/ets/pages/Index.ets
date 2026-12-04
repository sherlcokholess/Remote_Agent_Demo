import { common } from '@kit.AbilityKit';
import { preferences } from '@kit.ArkData';
import { webview } from '@kit.ArkWeb';
import { hilog } from '@kit.PerformanceAnalysisKit';

const PREFS_NAME = 'remote_agent';
const KEY_URL = 'base_url';
const DEFAULT_URL = 'http://192.168.3.10:8765';

@Entry
@Component
struct Index {
  @State baseUrl: string = DEFAULT_URL;
  @State inputUrl: string = DEFAULT_URL;
  @State canGoBack: boolean = false;
  @State showBar: boolean = true;
  private webController: webview.WebviewController = new webview.WebviewController();
  private prefStore: preferences.Preferences | null = null;

  aboutToAppear(): void {
    this.loadPrefs();
  }

  async loadPrefs(): Promise<void> {
    try {
      const ctx = this.getUIContext().getHostContext() as common.UIAbilityContext;
      this.prefStore = await preferences.getPreferences(ctx, PREFS_NAME);
      const saved = await this.prefStore.get(KEY_URL, DEFAULT_URL) as string;
      if (saved) {
        this.baseUrl = saved;
        this.inputUrl = saved;
      }
    } catch (e) {
      hilog.error(0x0000, 'RemoteAgent', 'load prefs failed: %{public}s', JSON.stringify(e));
    }
  }

  async saveUrl(url: string): Promise<void> {
    try {
      if (this.prefStore) {
        await this.prefStore.put(KEY_URL, url);
        await this.prefStore.flush();
      }
    } catch (e) {
      hilog.error(0x0000, 'RemoteAgent', 'save prefs failed: %{public}s', JSON.stringify(e));
    }
  }

  normalize(raw: string): string {
    let url = raw.trim();
    if (url.length === 0) {
      return this.baseUrl;
    }
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      url = 'http://' + url;
    }
    if (url.endsWith('/') && url.length > 8) {
      url = url.substring(0, url.length - 1);
    }
    return url;
  }

  navigate(): void {
    const url = this.normalize(this.inputUrl);
    this.baseUrl = url;
    this.inputUrl = url;
    this.saveUrl(url);
    try {
      this.webController.loadUrl(url);
    } catch (e) {
      hilog.error(0x0000, 'RemoteAgent', 'loadUrl failed: %{public}s', JSON.stringify(e));
    }
  }

  reload(): void {
    try {
      this.webController.refresh();
    } catch (e) {
      hilog.error(0x0000, 'RemoteAgent', 'refresh failed: %{public}s', JSON.stringify(e));
    }
  }

  goBack(): void {
    try {
      if (this.webController.accessBackward()) {
        this.webController.backward();
      }
    } catch (e) {
      hilog.error(0x0000, 'RemoteAgent', 'back failed: %{public}s', JSON.stringify(e));
    }
  }

  build() {
    Column() {
      if (this.showBar) {
        Row() {
          TextInput({ text: this.inputUrl, placeholder: 'http://192.168.3.10:8765' })
            .type(InputType.Normal)
            .backgroundColor($r('app.color.input_background'))
            .fontColor($r('app.color.text_primary'))
            .placeholderColor($r('app.color.text_secondary'))
            .height(40)
            .layoutWeight(1)
            .onChange((value: string) => {
              this.inputUrl = value;
            })
            .onSubmit(() => {
              this.navigate();
            })

          Button('打开')
            .fontSize(14)
            .height(40)
            .backgroundColor($r('app.color.accent'))
            .fontColor(Color.White)
            .margin({ left: 8 })
            .onClick(() => {
              this.navigate();
            })

          Button('刷新')
            .fontSize(14)
            .height(40)
            .backgroundColor(Color.Transparent)
            .fontColor($r('app.color.text_primary'))
            .border({ width: 1, color: $r('app.color.text_secondary') })
            .margin({ left: 6 })
            .onClick(() => {
              this.reload();
            })
        }
        .width('100%')
        .padding({ left: 10, right: 10, top: 8, bottom: 8 })
        .backgroundColor($r('app.color.bar_background'))
      } else {
        Row() {
          Button('−')
            .fontSize(18)
            .width(36)
            .height(36)
            .backgroundColor(Color.Transparent)
            .fontColor($r('app.color.text_primary'))
            .onClick(() => {
              this.showBar = true;
            })
        }
        .width('100%')
        .justifyContent(FlexAlign.End)
        .padding(6)
        .backgroundColor($r('app.color.bar_background'))
      }

      Web({ src: this.baseUrl, controller: this.webController })
        .width('100%')
        .layoutWeight(1)
        .darkMode(WebDarkMode.On)
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .fileAccess(false)
        .mixedMode(MixedMode.All)
        .onPageEnd((event: OnPageEndEvent) => {
          hilog.info(0x0000, 'RemoteAgent', 'page end: %{public}s', event.url);
        })
        .onErrorReceive((event: OnErrorReceiveEvent) => {
          hilog.error(0x0000, 'RemoteAgent', 'web error: %{public}s', JSON.stringify(event));
        })
    }
    .width('100%')
    .height('100%')
    .backgroundColor($r('app.color.page_background'))
  }
}
