# こぴぺたん会話室

[会話室を開く](https://c-a-p-engineer.github.io/copipetan-chat-room/) · [公開ページの使用技術・ライセンス](https://c-a-p-engineer.github.io/copipetan-chat-room/about.html) · [素材の出典](./LICENSE-ASSET.md)

3Dキャラクターを見ながら、文字や声で話せる会話室です。技術の質問では Qiita の公開記事を検索し、参考記事のリンク付きで答えます。APIキーは不要です。

**目次：** [キャラクター](#キャラクター) · [操作](#操作) · [仕組み](#仕組み) · [Qiita検索の図解](#qiita検索の図解) · [使用技術とライセンス](#使用技術とライセンス) · [開発](#動作環境と開発)

## キャラクター

| ルビィ（初期表示） | マスコットロボ | グリット |
| :---: | :---: | :---: |
| <img src="./blonde.png" alt="金髪、赤い瞳、紺と金の衣装のルビィ" width="170"> | <img src="./chibi-angle.png" alt="クリーム色の丸いマスコットロボ" width="170"> | <img src="./views/heavy-full.webp" alt="灰黒の装甲と琥珀色のスリットを持つ全身のグリット" width="170"> |
| 金髪と赤い瞳のアニメ調アバター。基本の声は **mio**。 | 丸いヘルメットの卓上ロボ。基本の声は **mio**。 | 琥珀色のバイザー、重い肩装甲と二脚を持つ無骨な工業ロボ。基本の声は男声の **yamato**。 |

- **ルビィ**は、pixivの旧VRoidサンプル **Victoria Rubin（β Ver AvatarSample_4）** の衣装・髪色・瞳を調整したモデルです。素体の改変と再配布ができることを[公式のCC0表記](https://vroid.pixiv.help/hc/ja/articles/360014900233)で確認しています。[素材の出典と変更点](./LICENSE-ASSET.md)
- **マスコットロボ**と**グリット**は手続き型の造形で制作した、会話室向けのオリジナルモデルです。

## 操作

1. 文字を入力して「送る」、または「マイク」を押して話します。声で話す場合は、話し終えて少し待つと送信されます。
2. どちらの入力も同じ「会話の履歴」に残り、最新の返事はキャラクターの横にも出ます。
3. 右上の設定でキャラクターと読み上げ音声を変更できます。音声スイッチを切ると文字だけで会話できます。
4. キャラの下の「顔アップ」「上半身」「全身」で画角を切り替えます。3Dはドラッグで手動回転できます。3Dが使えないときは、各画角の静止画を表示します。選んだ画角は端末に保存します。
5. 読み上げ中は「読み上げ停止」でその返事だけ止められます。音声設定はオンのままです。
6. 設定の「モーションお試し」から手振り・うなずき・よろこぶ動きを確認できます。ルビィは実際に笑顔の表情になり、ロボは各機体の動きや発光でよろこびを表します。静止画表示ではモーションは再生されません。

## 仕組み

| 機能 | どう動くか |
| --- | --- |
| 文字・音声の入力 | 文字は入力欄から送信。マイクでは短い無音を区切りにして、chibi-asrが音声を文字に変換します。 |
| 会話 | chibi-llmが選択中のキャラクターの話し方で返事を作ります。ルビィは親しげに、グリットは短く率直に、こぴぺたんは少しおちゃめに。履歴は入力方法やキャラを切り替えても共通です。 |
| 読み上げ | chibi-ttsが **mio** または **yamato** で読み上げます。返事を読んでいる間は、マイクから次の発話を受け付けない交互会話です。 |
| 口パクと動き | 音声の強さに合わせて口・顎が動きます。会話の直近の流れと返事を端末内で分類し、挨拶には手振り、喜びには笑顔、つらい話には静かなうなずきなどを自動で選びます。分類が間に合わない場合は簡易判定に切り替わります。文字だけの会話でも動きます。音素ごとの口形には切り替えていません。 |
| 3D表示 | Three.jsでGLBを描画します。キャラクターは別のモデルに読み替え、WebGLが使えない場合は同じモデルの静止画を表示します。 |
| 技術検索 | LangChainのQiita検索ツールをLangGraphから実行。記事の有無で応答を分け、検索語だけをQiitaに送ります。 |
| 保存と通信 | 音声・アバターごとの表示名などは端末に保存。会話履歴はページを閉じると消えます。会話と音声の処理はブラウザ内で行い、最初にライブラリとモデルを外部から取得します。 |

### モデルごとの動き

- ルビィは、骨組みで首と腕を動かし、顔に入っている口とまぶた、笑顔の形を切り替えます。
- マスコットロボは、頭部や腕などの部品を動かします。話しているときはバイザー内の口、待機中は目の表現が変わります。
- グリットは、首・肩・腕の部品と、バイザー下の可動式の顎を使います。腰から下にも装甲、膝関節、足があり、全身の画角で見られます。

## 使用技術とライセンス

| 技術・素材 | 用途 | ライセンス・出典 |
| --- | --- | --- |
| Three.js 0.176.0 | 3D表示・カメラ操作 | [MIT](https://github.com/mrdoob/three.js/blob/r176/LICENSE) |
| chibi-runtime 0.1.0 | ブラウザ内でAIを動かす | [Apache-2.0](https://github.com/simulacra-inc/chibi-runtime/blob/main/LICENSE) |
| chibi-llm | 返事の生成・仕草の判定 | [Apache-2.0](https://github.com/simulacra-inc/chibi-llm/blob/main/LICENSE) |
| chibi-asr | 音声入力の文字起こし | [Apache-2.0](https://github.com/simulacra-inc/chibi-asr/blob/main/LICENSE) |
| chibi-tts | 返事の読み上げ | [Apache-2.0](https://github.com/simulacra-inc/chibi-tts/blob/main/LICENSE) |
| chibi-yomi | 読み上げ用の読み・アクセント | [Apache-2.0](https://github.com/simulacra-inc/chibi-yomi/blob/main/LICENSE) |
| LangChain JS / LangGraph JS | Qiita検索ツールの定義 / 検索後の処理の分岐 | [MIT・同梱依存の詳細](./QIITA-THIRD-PARTY-NOTICES.txt) |
| ルビィの素体 | pixiv・VRoid Studio β版 Victoria Rubin | [CC0（素体）](https://vroid.pixiv.help/hc/ja/articles/360014900233) · [改変内容](./LICENSE-ASSET.md) |
| 会話室の独自コード・独自素材 | アプリ本体・オリジナルモデル等 | 別途の再利用ライセンスは未指定 |

上の依存ライブラリや素体に付く条件は、このリポジトリ全体に適用されるものではありません。

## 動作環境と開発

- 文字と音声の処理には WebAssembly SIMD が必要です。マイクを使うには HTTPS または localhost で開き、ブラウザのマイク利用を許可してください。
- ローカルで試す場合は、リポジトリ直下で `python3 -m http.server 8080` を起動し、`http://localhost:8080` を開きます。公開版は GitHub Pages の `master` ブランチ直下を配信します。
- アプリは静的HTML・CSS・JavaScriptで動き、ビルドやAPIキーは不要です。ライブラリはCDNから、AIモデルは配布元から取得します。

### 主なファイル

| ファイル | 役割 |
| --- | --- |
| [`index.html`](./index.html)・[`room.css`](./room.css) | 会話画面と画面レイアウト |
| [`chat.mjs`](./chat.mjs)・[`mic.worklet.mjs`](./mic.worklet.mjs) | 入力、履歴、音声制御 |
| [`engine.worker.mjs`](./engine.worker.mjs) | 端末内LLMへの接続、記事を使った回答、仕草・音声処理 |
| [`qiita-lookup.mjs`](./qiita-lookup.mjs) | 雑談と検索の振り分け、検索語の抽出、Qiita REST API、出典の検査 |
| [`qiita-graph.mjs`](./qiita-graph.mjs) | LangChainの検索ツール定義と、LangGraphの回答／根拠なしの分岐 |
| [`scripts/build-qiita.mjs`](./scripts/build-qiita.mjs)・[`tests/qiita.test.mjs`](./tests/qiita.test.mjs) | ブラウザ版のビルド、検索・分岐・エラー時のテスト |
| [`avatar-stage.mjs`](./avatar-stage.mjs)・[`avatar-motion.mjs`](./avatar-motion.mjs) | モデル表示、カメラ、口パク、仕草 |
| [`conversation-motion.mjs`](./conversation-motion.mjs) | モーションの選択肢と簡易判定 |
| [`about.html`](./about.html)・[`LICENSE-ASSET.md`](./LICENSE-ASSET.md) | 公開用の説明、素材の出典 |

## Qiita検索の図解

![質問を雑談と技術検索に振り分け、LangChainのQiita検索をLangGraphから実行する流れ](./docs/qiita-flow.svg)

| 入力の例 | 動作 |
| --- | --- |
| 「おはよう」 | Qiitaには通信せず、端末内LLMが返事を書く |
| 「PHP Laravel」 | 辞書にある技術名を組み合わせて自動検索。`PHP＋Laravel` や `PHPとLaravel` も同じ検索語になる |
| 「LangGraphで承認待ちってどう作る？」 | 技術語を抽出して検索し、関連する記事を根拠に返信 |
| 続けて「Pythonだと？」 | 直前に検索した技術名を引き継いで検索 |
| 入力欄に「FastAPI CORS」と入れて **Qiitaで調べる** | 自動判定を待たず、明示的に検索 |
| 記事なし・通信エラー・上限 | 状況を表示し、必要ならQiitaの検索画面に移動できる |

### 実装を読む順番

1. [`chat.mjs`](./chat.mjs) の `talk()` が入力を受け取ります。文字、音声、手動検索で入口を共有し、履歴に回答とリンクを追加します。
2. [`qiita-lookup.mjs`](./qiita-lookup.mjs) の `searchPlan()` が検索の要否を決めます。自動では技術名だけの入力や技術的な質問から、辞書にある技術名を抽出します。明示検索では入力欄の検索語を使います。
3. [`qiita-graph.mjs`](./qiita-graph.mjs) の `makeQiitaGraph()` で、LangChainの `tool()` に入力の型と実処理を指定します。LangGraphの `StateGraph` が検索結果に応じて「回答」「根拠なし／エラー」に分けます。LLMに行き先を選ばせる構成ではありません。
4. [`engine.worker.mjs`](./engine.worker.mjs) の `technical` 処理が候補記事の抜粋からブラウザ内で回答します。たとえば「PHP Laravel」で検索すると、関連する異なる記事を最大3件、回答より先に表示します。2件なら「Qiitaの関連記事（2件）」と実数を表示し、無関係な記事で埋めません。リンクはモデルが書いたURLではなく、APIが返した公開記事です。音声ではリンクを読み上げません。

### 通信・上限

- 検索時だけ [Qiita API v2](https://qiita.com/api/v2/docs#get-apiv2items) を認証なしで利用します。未認証の場合、上限は同一IPあたり毎時60リクエストです。
- 自動検索では検索語だけ、明示検索では入力した検索語をQiitaに送ります。会話履歴と録音は送信しません。回答の生成は端末内です。
- 技術名が拾えない質問は「Qiitaで調べる」を使ってください。Qiitaの記事は第三者の解説なので、実装に使うときは出典や公式ドキュメントも確認してください。

### ビルドとテスト

普段はビルド済みモジュールを配信するため、GitHub PagesにNode.jsやAPIキーは必要ありません。Qiitaの処理は最初の検索時に読み込みます。依存関係と[ライセンス](./QIITA-THIRD-PARTY-NOTICES.txt)はリポジトリで確認できます。

```sh
npm ci
npm run build:qiita
npm test
python3 -m http.server 8080
```

`npm test` はQiitaの応答とLLMをテストデータに置き換え、実際のLangChainツールとLangGraphの分岐を検証します。

設定の「表示名」はモデルごとに変更できます。「既定に戻す」でルビィなど元の名前に戻ります。Qiitaへ実際に送った検索語は、該当する返事の上に表示します。

「Qiita 自動 ON/OFF」はこの端末に保存し、その発言時の状態を会話履歴に表示します。OFFでも「Qiitaで調べる」から手動で検索できます。技術名だけの入力（例：AWS）も自動検索の対象です。
「キータで調べて」も明示検索になります。[技術用語辞書](./qiita-terms.mjs)で「パイソン → Python」など音声入力の別名を検索向けの表記へ揃えます。

## 表情・身振りと感情デバッグ

挨拶、喜び、心配などが会話から読み取れる場合に動きを選びます。技術検索や判断できない場合は、動きを足さないこともあります。「ダンスして」と頼むか、設定の「モーションお試し → ダンス」を押すと、音楽なしの短い振り付けを再生します。ルビィは実際の骨と笑顔のモーフ、グリットは機体の関節と発光、マスコットはフリッパーと胴体を使います。

会話履歴の上の **感情デバッグ** で演技用の「喜・怒・哀・楽」と、直前からの増減、選んだ動き、理由、モデルで使える動きを表示します。値はアバターごとにそのページ内だけに残り、人の感情を測った結果ではありません。狭い画面では表示がアバターの下に移ります。

- [`avatar-emotion.mjs`](./avatar-emotion.mjs)：発言と返信の分類、動かさない条件、値と差分。
- [`avatar-motion.mjs`](./avatar-motion.mjs)・[`mascot-motion.mjs`](./mascot-motion.mjs)：GLBの関節・表情への反映と振り付け。
- [`emotion-panel.mjs`](./emotion-panel.mjs)：開閉・レーダー図と各ターンの結果。

### 表情を個別に試す

「喜んでみて」「怒ってみ」「悲しんで」「楽しそうに」で、それぞれの顔をすぐ試せます。「起こってみ」は短い表情の指示としてのみ「怒ってみ」と同じ扱いです。朝の起床などの文には反応しません。これらの指示は検索や会話モデルの返事を待たず、表示と動作に反映されます。

感情デバッグの **喜・怒・哀・楽** ボタンからもテストできます。ルビィは元のCC0素体由来の4表情モーフ、ロボットは既存の目・発光・首の動作を使います。ルビィの「手を振って」は、目を基準に肩と肘を曲げ、頬の横で手首を振ります。ダンスと表情に音楽は付きません。
