# 意味論（暫定）
基本述語 P(x1,...,xn)。文頭項=x1、その後の項はx2以降。ra/re/ri/ro/ru は1〜5を明示し、既に使用した位置の再指定は禁止。go は述語先行で1個以上のタグ必須。省略位置と ho は unspecified であり、存在量化・任意値・真偽ではない。

dona(giver,gift,recipient) の3形式は同一AST。safari(traveler,destination,origin,means) は4項。辞書の proposition は ke ... ki を要求し、他は entity とする。ho はいずれも許容。個体変数 za/ze/zi/zo/zu は an/en により束縛、内側の同名束縛はシャドーイング。自由変数を拒否。lo は文脈依存の対象記述で一項述語に限定、la は名前参照。人称・数・性別・参照は文脈依存、性別標識なし。nu/li は複数を指すが集合意味論は未定。

## 論理
e=∧, o=包含的∨, eo=排他的∨, no=¬, si=実質含意→（因果とは異なる）, bi=↔, an=∀, en=∃。前置演算子の引数は ke ... ki によりスコープを明示。真理値表は logic/truth.mjs。量化の対象領域は文脈依存の個体領域。例 an za ke si ke za manu ki ke za biyo ki ki. = ∀x(Manu(x)→Biyo(x))。
en za ke e ke za manu ki ke za sana ki ki. = ∃x(Manu(x)∧Sana(x))。

## 時制・発話・証拠性
pa過去、na現在、fu未来。無標は文脈依存で現在を仮定しない。mi pa no ama tu. は pa ke no ke mi ama tu ki ki. と同じ構造。no ke pa ke ... ki ki. は別の作用範囲。ka は疑問、pe は依頼。se=直接観測、he=報告、du=推論、te=検証したと述べる、ha=仮説、ne=判断不能。証拠性は文全体のメタデータであり真理値演算ではない。初期版は mood/evidence を一つだけ許す。

## 命題と限界
mi sabi ke tu sana ki. = Sabi(mi,Prop(Sana(tu)))。mi yau ke tu biba lo pani ki. = 願望。命題型と様相、知識の事実性、願望の非事実性、時間・数・集合・確率・比較・因果・指示・敬意・比喩・文学的表現の形式意味論は未確定。ASTを返せることは参照解決や真理判定ができることを意味しない。ロジバンとの相互変換は将来、項構造と意味定義を媒介して検証する。

## 参照実装の資源受入条件
P を parseSentence、G を generate とする。受理する文 s は、文法・型・束縛検査に加え、入力と G(P(s)) の両方が UTF-16 コード単位で 16384 以下、AST の各経路の命題ノード深さが 128 以下（根を1とし、時制・否定の暗黙ノードおよび命題型項の内部を含む）でなければならない。表層の再帰深さは別の防御上限128。jo の左結合述語鎖は命題深さに数えず、文字数で制限し、生成は反復処理する。正規化で上限を超える表層文は受理しない。これにより資源条件を含めた往復不変条件 P(G(P(s))) = P(s) を目標とする。境界試験と固定seed試験は全入力についての形式証明ではない。

二値演算の API は truth("no", p) と truth(op, p, q)（e/o/eo/si/bi）。引数数と真偽値型を厳密に検査する。時制・量化・述語そのものの真理判定は対象外。
