# こぴぺたん会話室

金髪・赤目・ピンクのインナーカラーのフィギュア風マスコットと会話する試作です。APIキー不要。静的なGitHub Pagesに置けます。

- 入力：文字チャット、またはマイクをオンにし、話し終えて少し待つと自動送信。
- 返事：chibi-llm。声はchibi-ttsのmio・yamatoを選択できます。
- 音声入力：chibi-asr。声で返している間はマイク音声を処理しない交互会話です。同時発話・割り込みには未対応。
- 最初にライブラリとモデルを取得します。対応するWebAssembly SIMD、マイク用にHTTPSまたはlocalhost、3D表示用にWebGLが必要です。モデルが取得できないときはエラーを出し、ダミーの返事はしません。3Dを取得できなくても静止画を出します。
- 公開元はブランチのルートを選んでください。ローカルの場合、同一ディレクトリで `python3 -m http.server 8080` を実行し、localhost:8080 を開きます。

使用ライブラリ：Three.js（MIT）、chibi-runtimeとchibiモデル（Apache-2.0）。モデルとランタイムの取得先：GitHub上の simulacra-inc/chibi-runtime、Hugging Face上の公開chibiモデル、npm用CDN。会話の入力はページから会話サーバーには送信しません。会話履歴は開いている間のみメモリに保持します。
