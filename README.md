# Samalinga（サマリンガ）

国際論理補助言語（International Logical Auxiliary Language, ILAL）。地球同語（Lingwa de Planeta）の国際的語彙と学習容易性、ロジバンの述語・項構造・論理的精密性を統合する独立した人工言語です。

**状態: v0.1.0-draft（設計・実装の初期提案。正式言語仕様ではない）**

| 例 | 意味 |
|---|---|
| mi ama tu. | 私はあなたを愛する。 |
| mi dona lo kitabu tu. | 私はあなたに本を与える。 |
| go dona ra mi re lo kitabu ri tu. | 同じ意味の項明示形式。 |
| an za ke si ke za manu ki ke za biyo ki ki. | すべての人間は生物である。 |

## 文書
- [設計全体・比較・設計理念](specification/design.md)
- [音韻](specification/phonology.md) / [形態・語彙](specification/morphology.md)
- [文法 EBNF](specification/grammar.ebnf) / [意味論](specification/semantics.md) / [造語](specification/word-formation.md)
- [基本語根](lexicon/roots.json) / [文法語](lexicon/particles.json) / [項構造](lexicon/semantic-frames.json)
- [初級教材](lessons/01-basics.md) / [例文コーパス](corpus/examples.json)
- [評価計画](evaluation/plan.md) / [開発ロードマップ](ROADMAP.md) / [開発規約](CONTRIBUTING.md)

## 試作の実行
Node.js 22 以上。外部 npm 依存なし。ネットワーク不要。
```sh
node parser/cli.mjs "mi dona lo kitabu tu."
node tests/check.mjs
```

パーサーは正規化ASTを返し、generator はASTを項明示形式に戻す。logic は二値の命題演算のみを実装する。自動翻訳、音声解析、一般推論、参照解決、完全な意味論は未実装。

本リポジトリは他のロジバン関連プロジェクトから独立する。第三者辞書・コーパス・モデルは取り込んでいない。ライセンスは所有者決定待ち。
