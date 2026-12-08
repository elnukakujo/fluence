"""A frozen pile (RC-29) is served as exactly those cards, in that order, each vocabulary on its stored side."""
from test_review_scopes import seed, L, U
from lapp.services import ReviewService
from lapp.services.features.review_queue import Scope


def test_daily_queue_ids_rebuild_the_same_cards(db):
    seed(db)
    svc = ReviewService()
    queue = svc.get_review_cards(language_id=L, user_id=U, as_dict=True, scope=Scope())
    ids = [c.get("card_id") or c["id"] for c in queue]
    n = len([c for c in queue if not c["spare"]])
    back = svc.cards_for_ids(L, U, ids, n)
    assert [c.get("card_id") or c["id"] for c in back] == ids
    assert [c.get("side") for c in back] == [c.get("side") for c in queue]
    assert [c["spare"] for c in back] == [c["spare"] for c in queue]
    assert any(c.get("side") == "back" for c in back) or any(c.get("side") == "front" for c in back)


def test_a_hand_made_pile_keeps_its_order_sides_spares_and_skips_the_gone(db):
    seed(db)
    pile = ["voc_V1#back", "gram_G0", "voc_V1#front", "gone_X1", "voc_V0#front", "call_C0", "ex_E0", "ex_E1"]
    cards = ReviewService().cards_for_ids(L, U, pile, 7)
    assert [c.get("card_id") or c["id"] for c in cards] == ["voc_V1#back", "gram_G0", "voc_V1#front", "voc_V0#front", "call_C0", "ex_E0", "ex_E1"]
    assert [c.get("side") for c in cards[:3]] == ["back", None, "front"]
    assert [c["spare"] for c in cards] == [False] * 6 + [True]


def test_ids_of_another_language_or_a_wrong_shape_are_not_served(db):
    seed(db)
    from lapp.models.containers import Language
    with db.session_scope() as s:
        db.insert(Language(id="lang_L2", user_id=U, name="K", target_iso639_2t="kor"), session=s, commit=False)
    # voc_V0 belongs to lang_L1; a bare vocabulary id (no side) and a side on a grammar are malformed
    assert ReviewService().cards_for_ids("lang_L2", U, ["voc_V0#front", "ex_E0"], 2) == []
    assert ReviewService().cards_for_ids(L, U, ["voc_V0", "gram_G0#front", "voc_V0#left", "word_W0"], 4) == []
