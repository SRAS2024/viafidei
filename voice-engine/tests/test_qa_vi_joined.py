"""Vietnamese syllable error rate: a name the text writes as one word (Kitô, Giêsu, Phêrô) and
Whisper writes by syllables (Ki-tô, Ki tô), or the other way round, is one word heard right.

The Saint Anne novena's line "Đáng chịu lấy những sự Chúa Kitô đã hứa." failed four perfect takes
twice (ser 0.222 > 0.15: 'kitô' against 'ki', 'tô' is two errors in nine syllables)."""
import qa

REF = "Đáng chịu lấy những sự Chúa Kitô đã hứa."


def test_a_name_written_whole_is_one_word_when_heard_by_syllables():
    assert qa.ser(REF, "đáng chịu lấy những sự chúa ki-tô đã hứa", "vi") == 0.0
    assert qa.ser(REF, "Đáng chịu lấy những sự Chúa Ki tô đã hứa.", "vi") == 0.0
    assert qa.ser(REF, "đáng chịu lấy những sự chúa kitô đã hứa", "vi") == 0.0


def test_and_the_other_way_round():
    assert qa.ser("Lạy Chúa Ki-tô, xin thương xót chúng con.", "lạy chúa kitô xin thương xót chúng con", "vi") == 0.0


def test_longer_names_and_the_northern_fold():
    # the fold turns a syllable's first r or gi into d, which a whole word keeps inside it
    assert qa.ser("cầu cho chúng con Maria", "cầu cho chúng con ma-ri-a", "vi") == 0.0
    assert qa.ser("thành Giêrusalem", "thành giê ru sa lem", "vi") == 0.0
    assert qa.ser("Thánh Phêrô", "thánh phê-rô", "vi") == 0.0
    assert qa.ser("Thánh Phaolô Tông Đồ", "thánh pha ô lô tông đồ", "vi") > 0  # a wrong syllable


def test_a_wrong_or_missing_syllable_still_counts():
    # a wrong tone in the split name is not the word: two errors, as before
    assert round(qa.ser(REF, "đáng chịu lấy những sự chúa ki-to đã hứa", "vi"), 3) == 0.222
    # a dropped word
    assert round(qa.ser(REF, "đáng chịu lấy những chúa ki-tô đã hứa", "vi"), 3) == 0.111
    # a run is joined only into a word the text has
    assert qa.joined_like(["ki", "tô", "ki", "tô"], {"kitô"}) == ["kitô", "kitô"]
    assert qa.joined_like(["ki", "tô"], {"tô"}) == ["ki", "tô"]


def test_only_vietnamese_joins():
    assert qa.ser("你好", "你好", "zh") == 0.0
    r, h = qa.syllables_of("你好", "zh"), qa.syllables_of("你 好", "zh")
    assert qa.ser("你好", "你 好", "zh") == (0.0 if r == h else qa.edit_distance(r, h) / len(r))
