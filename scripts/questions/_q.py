"""Helper used by question source files.

q(topic, difficulty, question, expected_answer, concepts, mistakes, follow_ups, roles=None, t=None)
  difficulty: b | i | a | e
  concepts / mistakes: semicolon-separated
  follow_ups: pipe-separated
"""


def q(topic, d, question, answer, concepts, mistakes, follow, roles=None, t=None):
    return {"topic": topic, "d": d, "q": question, "a": answer, "concepts": concepts,
            "mistakes": mistakes, "follow": follow, "roles": roles, "t": t}
