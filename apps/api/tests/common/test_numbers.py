from aptum_api.common.numbers import normalize_number, numbers_in


def test_number_extraction_and_normalization():
    assert numbers_in("Served 12,000 users, cut 35% latency, 2x faster, 4.70 stars, S3 and EC2") == [
        "12000", "35", "2", "4.7",
    ]
    assert numbers_in("p95 down to 200ms on 5GB") == ["200", "5"]
    assert normalize_number("1,5") == "1.5"
