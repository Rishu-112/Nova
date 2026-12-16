"""Verify every coding problem: SQL references run on both datasets; Python tests match reference solutions."""
import json
import math
import sqlite3
from collections import Counter
from pathlib import Path

import pytest

PROBLEMS = json.loads((Path(__file__).resolve().parents[1] / "app" / "data" / "coding_problems.json").read_text("utf-8"))


def _run(schema, seed, query):
    con = sqlite3.connect(":memory:")
    con.executescript(schema + seed)
    return con.execute(query).fetchall()


@pytest.mark.parametrize("p", [p for p in PROBLEMS if p["language"] == "sql"], ids=lambda p: p["id"])
def test_sql_reference_runs(p):
    visible = _run(p["schema"], p["seed"], p["reference"])
    hidden = _run(p["schema"], p["hidden_seed"], p["reference"])
    assert visible, "reference returns rows on visible data"
    assert hidden, "reference returns rows on hidden data"
    assert visible != hidden, "hidden dataset must differ from visible"


def two_sum(nums, target):
    seen = {}
    for i, n in enumerate(nums):
        if target - n in seen:
            return [seen[target - n], i]
        seen[n] = i


def is_valid(s):
    st, pairs = [], {")": "(", "]": "[", "}": "{"}
    for ch in s:
        if ch in "([{":
            st.append(ch)
        elif not st or st.pop() != pairs[ch]:
            return False
    return not st


def top_k_words(words, k):
    c = Counter(words)
    return sorted(c, key=lambda w: (-c[w], w))[:k]


def moving_average(nums, k):
    return [round(sum(nums[i:i + k]) / k, 2) for i in range(len(nums) - k + 1)]


def group_anagrams(words):
    g = {}
    for w in words:
        g.setdefault("".join(sorted(w)), []).append(w)
    return sorted((sorted(v) for v in g.values()), key=lambda x: x[0])


def merge_intervals(iv):
    out = []
    for s, e in sorted(iv):
        if out and s <= out[-1][1]:
            out[-1][1] = max(out[-1][1], e)
        else:
            out.append([s, e])
    return out


def longest_unique(s):
    last, left, best = {}, 0, 0
    for i, ch in enumerate(s):
        if ch in last and last[ch] >= left:
            left = last[ch] + 1
        last[ch] = i
        best = max(best, i - left + 1)
    return best


def precision_recall(t, p):
    tp = sum(1 for a, b in zip(t, p) if a == b == 1)
    fp = sum(1 for a, b in zip(t, p) if a == 0 and b == 1)
    fn = sum(1 for a, b in zip(t, p) if a == 1 and b == 0)
    pr = tp / (tp + fp) if tp + fp else 0.0
    rc = tp / (tp + fn) if tp + fn else 0.0
    return [round(pr, 3), round(rc, 3)]


def flatten(items):
    out = []
    for x in items:
        out.extend(flatten(x) if isinstance(x, list) else [x])
    return out


def retention(events, m1, m2):
    a = {u for u, m in events if m == m1}
    b = {u for u, m in events if m == m2}
    return round(100 * len(a & b) / len(a), 1) if a else 0.0


def binary_search(nums, target):
    lo, hi = 0, len(nums) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1


def zscore_outliers(values, threshold):
    n = len(values)
    mean = sum(values) / n
    std = math.sqrt(sum((v - mean) ** 2 for v in values) / n)
    if std == 0:
        return []
    return [i for i, v in enumerate(values) if abs(v - mean) / std > threshold]


REF = {f.__name__: f for f in [two_sum, is_valid, top_k_words, moving_average, group_anagrams, merge_intervals,
                                longest_unique, precision_recall, flatten, retention, binary_search, zscore_outliers]}


@pytest.mark.parametrize("p", [p for p in PROBLEMS if p["language"] == "python"], ids=lambda p: p["id"])
def test_python_tests_match_reference(p):
    fn = REF[p["entry"]]
    for case in p["tests"] + p["hidden_tests"]:
        assert fn(*json.loads(json.dumps(case["args"]))) == case["expected"], (p["id"], case)
