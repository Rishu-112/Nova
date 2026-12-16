"""Coding problems for the playground and coding interview rounds.

Python problems: candidate implements `entry`; visible tests are shown, hidden tests validate on submit.
SQL problems: candidate query result is compared to the reference query on the visible seed data
and on a separate hidden dataset (order-insensitive unless `ordered` is True).
Run via scripts/build_questions.py (imported there) or directly.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

ECOM_SCHEMA = """
CREATE TABLE customers (customer_id INTEGER PRIMARY KEY, name TEXT, city TEXT, signup_date TEXT);
CREATE TABLE products (product_id INTEGER PRIMARY KEY, name TEXT, category TEXT, price REAL);
CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id INTEGER REFERENCES customers(customer_id), order_date TEXT, status TEXT);
CREATE TABLE order_items (order_id INTEGER REFERENCES orders(order_id), product_id INTEGER REFERENCES products(product_id), quantity INTEGER);
"""
ECOM_SEED = """
INSERT INTO customers VALUES (1,'Asha','Bangalore','2024-01-05'),(2,'Rahul','Mumbai','2024-01-20'),(3,'Meera','Delhi','2024-02-11'),(4,'Vikram','Bangalore','2024-03-02'),(5,'Sara','Pune','2024-03-15');
INSERT INTO products VALUES (1,'Laptop','Electronics',55000),(2,'Headphones','Electronics',2500),(3,'Desk','Furniture',8000),(4,'Chair','Furniture',4500),(5,'Notebook','Stationery',120),(6,'Monitor','Electronics',12000),(7,'Pen Stand','Stationery',300);
INSERT INTO orders VALUES (101,1,'2024-02-01','completed'),(102,1,'2024-03-10','completed'),(103,2,'2024-02-15','cancelled'),(104,2,'2024-03-20','completed'),(105,3,'2024-03-05','completed'),(106,4,'2024-04-01','completed'),(107,1,'2024-04-12','completed'),(108,3,'2024-04-18','returned');
INSERT INTO order_items VALUES (101,1,1),(101,5,3),(102,2,2),(103,3,1),(104,4,2),(104,5,10),(105,6,1),(105,2,1),(106,3,1),(106,4,1),(107,6,2),(108,1,1);
"""
ECOM_HIDDEN = """
INSERT INTO customers VALUES (1,'Ana','Chennai','2024-01-01'),(2,'Bo','Chennai','2024-01-02'),(3,'Cy','Kolkata','2024-02-01'),(4,'Dev','Kolkata','2024-02-03'),(5,'Eli','Jaipur','2024-02-09'),(6,'Fay','Jaipur','2024-03-09');
INSERT INTO products VALUES (1,'Phone','Electronics',30000),(2,'Lamp','Furniture',1500),(3,'Pen','Stationery',50),(4,'Tablet','Electronics',25000),(5,'Shelf','Furniture',6000),(6,'Stapler','Stationery',200);
INSERT INTO orders VALUES (1,1,'2024-01-10','completed'),(2,1,'2024-01-11','completed'),(3,2,'2024-02-01','completed'),(4,3,'2024-02-02','cancelled'),(5,3,'2024-02-20','completed'),(6,4,'2024-03-01','completed'),(7,5,'2024-03-02','completed'),(8,5,'2024-03-03','completed'),(9,5,'2024-03-04','returned');
INSERT INTO order_items VALUES (1,1,1),(2,3,20),(3,2,2),(4,4,1),(5,4,1),(5,3,5),(6,5,1),(7,1,2),(8,2,1),(9,4,1);
"""
EMP_SCHEMA = """
CREATE TABLE departments (dept_id INTEGER PRIMARY KEY, dept_name TEXT);
CREATE TABLE employees (emp_id INTEGER PRIMARY KEY, name TEXT, dept_id INTEGER REFERENCES departments(dept_id), manager_id INTEGER, salary INTEGER, hire_date TEXT);
"""
EMP_SEED = """
INSERT INTO departments VALUES (1,'Analytics'),(2,'Engineering'),(3,'Sales');
INSERT INTO employees VALUES (1,'Kiran',2,NULL,250000,'2019-04-01'),(2,'Lata',1,1,180000,'2020-06-15'),(3,'Manoj',1,2,120000,'2021-01-10'),(4,'Nisha',1,2,120000,'2022-03-01'),(5,'Omar',2,1,200000,'2020-09-09'),(6,'Priya',2,5,210000,'2023-02-20'),(7,'Ravi',3,1,90000,'2021-07-07'),(8,'Sneha',3,7,95000,'2022-11-11');
"""
EMP_HIDDEN = """
INSERT INTO departments VALUES (1,'Data'),(2,'Platform'),(3,'Ops'),(4,'Legal');
INSERT INTO employees VALUES (1,'A',2,NULL,300000,'2018-01-01'),(2,'B',1,1,150000,'2019-01-01'),(3,'C',1,2,150000,'2020-01-01'),(4,'D',1,2,140000,'2021-01-01'),(5,'E',2,1,160000,'2019-05-05'),(6,'F',3,1,80000,'2020-05-05'),(7,'G',3,6,85000,'2021-05-05'),(8,'H',3,6,70000,'2022-05-05');
"""
EVENTS_SCHEMA = """
CREATE TABLE logins (user_id INTEGER, login_date TEXT);
"""
EVENTS_SEED = """
INSERT INTO logins VALUES (1,'2024-05-01'),(1,'2024-05-02'),(1,'2024-05-03'),(1,'2024-05-05'),(2,'2024-05-01'),(2,'2024-05-01'),(2,'2024-05-02'),(3,'2024-05-10'),(3,'2024-05-11'),(3,'2024-05-12'),(3,'2024-05-13');
"""
EVENTS_HIDDEN = """
INSERT INTO logins VALUES (7,'2024-01-01'),(7,'2024-01-03'),(8,'2024-01-01'),(8,'2024-01-02'),(8,'2024-01-03'),(8,'2024-01-04'),(8,'2024-01-05'),(9,'2024-02-01');
"""

ECOM = {"schema": ECOM_SCHEMA, "seed": ECOM_SEED, "hidden_seed": ECOM_HIDDEN,
        "tables": ["customers", "products", "orders", "order_items"],
        "relationships": ["orders.customer_id -> customers.customer_id", "order_items.order_id -> orders.order_id",
                          "order_items.product_id -> products.product_id"]}
EMP = {"schema": EMP_SCHEMA, "seed": EMP_SEED, "hidden_seed": EMP_HIDDEN, "tables": ["departments", "employees"],
       "relationships": ["employees.dept_id -> departments.dept_id", "employees.manager_id -> employees.emp_id"]}
EVT = {"schema": EVENTS_SCHEMA, "seed": EVENTS_SEED, "hidden_seed": EVENTS_HIDDEN, "tables": ["logins"],
       "relationships": []}


def sql(pid, title, diff, prompt, db, reference, ordered=False, hints="", notes=""):
    return {"id": pid, "language": "sql", "title": title, "difficulty": diff, "topic": "SQL Coding",
            "prompt": prompt, **db, "reference": reference.strip(), "ordered": ordered, "hints": hints,
            "solution_notes": notes or f"Reference approach: {reference.strip()}", "starter": "-- Write your query here\nSELECT\n"}


def py(pid, title, diff, prompt, entry, starter, tests, hidden, notes, constraints=""):
    return {"id": pid, "language": "python", "title": title, "difficulty": diff, "topic": "Python Coding",
            "prompt": prompt, "entry": entry, "starter": starter, "tests": tests, "hidden_tests": hidden,
            "solution_notes": notes, "constraints": constraints}


PROBLEMS = [
    sql("SQLC-01", "Revenue by category", "beginner",
        "Return each product category and its total revenue (price x quantity) from completed orders only. Columns: category, revenue. Order by revenue descending.",
        ECOM, """SELECT p.category, SUM(p.price * oi.quantity) AS revenue
FROM order_items oi JOIN orders o ON o.order_id = oi.order_id JOIN products p ON p.product_id = oi.product_id
WHERE o.status = 'completed' GROUP BY p.category ORDER BY revenue DESC""", ordered=True,
        hints="Join three tables, filter status, group by category."),
    sql("SQLC-02", "Customers with no orders", "beginner",
        "List the names of customers who have never placed any order. Column: name.",
        ECOM, "SELECT c.name FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)",
        hints="Anti-join with LEFT JOIN ... IS NULL or NOT EXISTS."),
    sql("SQLC-03", "Top customer per city", "intermediate",
        "For each city, return the customer with the highest total completed spend. Include ties. Columns: city, name, total_spend. Exclude customers with no completed orders.",
        ECOM, """WITH spend AS (
  SELECT c.city, c.name, SUM(p.price * oi.quantity) AS total_spend
  FROM customers c JOIN orders o ON o.customer_id = c.customer_id AND o.status = 'completed'
  JOIN order_items oi ON oi.order_id = o.order_id JOIN products p ON p.product_id = oi.product_id
  GROUP BY c.customer_id),
r AS (SELECT *, RANK() OVER (PARTITION BY city ORDER BY total_spend DESC) rk FROM spend)
SELECT city, name, total_spend FROM r WHERE rk = 1""", hints="Aggregate first, then RANK() partitioned by city."),
    sql("SQLC-04", "Monthly completed revenue with growth", "intermediate",
        "Return month (YYYY-MM), revenue from completed orders, and prev_revenue (previous month's revenue, NULL for the first month). Order by month.",
        ECOM, """WITH m AS (
  SELECT strftime('%Y-%m', o.order_date) AS month, SUM(p.price * oi.quantity) AS revenue
  FROM orders o JOIN order_items oi ON oi.order_id = o.order_id JOIN products p ON p.product_id = oi.product_id
  WHERE o.status = 'completed' GROUP BY month)
SELECT month, revenue, LAG(revenue) OVER (ORDER BY month) AS prev_revenue FROM m ORDER BY month""", ordered=True,
        hints="SQLite uses strftime('%Y-%m', date). Use LAG over the monthly aggregate."),
    sql("SQLC-05", "Second highest salary per department", "intermediate",
        "For each department, return the second highest distinct salary. Columns: dept_name, salary. Departments with fewer than two distinct salaries should be excluded.",
        EMP, """WITH r AS (SELECT d.dept_name, e.salary, DENSE_RANK() OVER (PARTITION BY e.dept_id ORDER BY e.salary DESC) rk
FROM employees e JOIN departments d ON d.dept_id = e.dept_id)
SELECT DISTINCT dept_name, salary FROM r WHERE rk = 2""", hints="DENSE_RANK handles ties."),
    sql("SQLC-06", "Employees earning more than their manager", "intermediate",
        "Return the names of employees whose salary is greater than their manager's salary. Columns: employee, manager.",
        EMP, """SELECT e.name AS employee, m.name AS manager FROM employees e JOIN employees m ON e.manager_id = m.emp_id
WHERE e.salary > m.salary""", hints="Self join employees to employees."),
    sql("SQLC-07", "Department headcount and average salary", "beginner",
        "Return every department with its headcount and average salary rounded to 0 decimals, including departments with no employees (headcount 0, avg_salary NULL). Columns: dept_name, headcount, avg_salary.",
        EMP, """SELECT d.dept_name, COUNT(e.emp_id) AS headcount, ROUND(AVG(e.salary), 0) AS avg_salary
FROM departments d LEFT JOIN employees e ON e.dept_id = d.dept_id GROUP BY d.dept_id""",
        hints="LEFT JOIN from departments and COUNT a column from employees."),
    sql("SQLC-08", "Longest login streak", "advanced",
        "For each user, return their longest streak of consecutive login days. A user may log in multiple times a day. Columns: user_id, longest_streak.",
        EVT, """WITH d AS (SELECT DISTINCT user_id, login_date FROM logins),
g AS (SELECT user_id, login_date, julianday(login_date) - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY login_date) AS grp FROM d),
s AS (SELECT user_id, COUNT(*) AS streak FROM g GROUP BY user_id, grp)
SELECT user_id, MAX(streak) AS longest_streak FROM s GROUP BY user_id""",
        hints="Gaps and islands: date minus row number is constant within a streak."),
    sql("SQLC-09", "Repeat purchasers", "intermediate",
        "Return the share of customers with at least one completed order who have two or more completed orders, as a decimal rounded to 2 places. Column: repeat_rate.",
        ECOM, """WITH c AS (SELECT customer_id, COUNT(*) n FROM orders WHERE status = 'completed' GROUP BY customer_id)
SELECT ROUND(1.0 * SUM(CASE WHEN n >= 2 THEN 1 ELSE 0 END) / COUNT(*), 2) AS repeat_rate FROM c""",
        hints="Count orders per customer first; avoid integer division."),
    sql("SQLC-10", "Order status breakdown", "beginner",
        "Return each order status with the number of orders and its percentage of all orders rounded to 1 decimal. Columns: status, orders, pct.",
        ECOM, """SELECT status, COUNT(*) AS orders, ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (), 1) AS pct FROM orders GROUP BY status""",
        hints="Use a window total SUM(COUNT(*)) OVER ()."),
    sql("SQLC-11", "Products never ordered", "beginner",
        "List names of products that appear in no order at all. Column: name.",
        ECOM, "SELECT p.name FROM products p LEFT JOIN order_items oi ON oi.product_id = p.product_id WHERE oi.product_id IS NULL"),
    sql("SQLC-12", "Running revenue per customer", "advanced",
        "For completed orders, return customer_id, order_id, order_total and running_total (cumulative order totals per customer by order_date). Order by customer_id, order_date.",
        ECOM, """WITH t AS (SELECT o.customer_id, o.order_id, o.order_date, SUM(p.price * oi.quantity) AS order_total
FROM orders o JOIN order_items oi ON oi.order_id = o.order_id JOIN products p ON p.product_id = oi.product_id
WHERE o.status = 'completed' GROUP BY o.order_id)
SELECT customer_id, order_id, order_total,
 SUM(order_total) OVER (PARTITION BY customer_id ORDER BY order_date ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_total
FROM t ORDER BY customer_id, order_date""", ordered=True, hints="Aggregate to order level before the window."),

    py("PYC-01", "Two Sum", "beginner",
       "Given a list of integers nums and an integer target, return the indices [i, j] (i < j) of the two numbers that add up to target. Exactly one solution exists.",
       "two_sum", "def two_sum(nums, target):\n    # your code here\n    pass\n",
       [{"args": [[2, 7, 11, 15], 9], "expected": [0, 1]}, {"args": [[3, 2, 4], 6], "expected": [1, 2]}],
       [{"args": [[3, 3], 6], "expected": [0, 1]}, {"args": [[-1, -2, -3, -4, -5], -8], "expected": [2, 4]},
        {"args": [list(range(1000)), 1997], "expected": [998, 999]}],
       "Single pass with a dict from value to index: O(n) time, O(n) space.", "2 <= len(nums) <= 10^4"),
    py("PYC-02", "Valid brackets", "beginner",
       "Return True if the string s containing only ()[]{} is balanced, otherwise False.",
       "is_valid", "def is_valid(s):\n    pass\n",
       [{"args": ["()[]{}"], "expected": True}, {"args": ["(]"], "expected": False}],
       [{"args": ["([{}])"], "expected": True}, {"args": ["(("], "expected": False}, {"args": [""], "expected": True},
        {"args": ["){"], "expected": False}],
       "Stack of opening brackets; check matches on close; stack must be empty at the end. O(n)."),
    py("PYC-03", "Top K frequent words", "intermediate",
       "Return the k most frequent words in the list, sorted by frequency descending, ties broken alphabetically.",
       "top_k_words", "def top_k_words(words, k):\n    pass\n",
       [{"args": [["a", "b", "a", "c", "b", "a"], 2], "expected": ["a", "b"]},
        {"args": [["x", "y", "z"], 2], "expected": ["x", "y"]}],
       [{"args": [["the", "day", "is", "sunny", "the", "the", "sunny", "is", "is"], 4], "expected": ["is", "the", "sunny", "day"]},
        {"args": [["b", "a"], 1], "expected": ["a"]}],
       "Counter + sort by (-count, word): O(n log n); a heap gives O(n log k)."),
    py("PYC-04", "Moving average", "beginner",
       "Return a list of the moving averages of window size k over nums (length len(nums)-k+1), rounded to 2 decimals.",
       "moving_average", "def moving_average(nums, k):\n    pass\n",
       [{"args": [[1, 2, 3, 4, 5], 2], "expected": [1.5, 2.5, 3.5, 4.5]}, {"args": [[10, 20, 30], 3], "expected": [20.0]}],
       [{"args": [[5], 1], "expected": [5.0]}, {"args": [[1, 1, 1, 10], 2], "expected": [1.0, 1.0, 5.5]}],
       "Sliding window sum: add the new element, subtract the outgoing one. O(n)."),
    py("PYC-05", "Group anagrams", "intermediate",
       "Group words that are anagrams. Return a list of groups; sort words inside each group, and sort groups by their first word.",
       "group_anagrams", "def group_anagrams(words):\n    pass\n",
       [{"args": [["eat", "tea", "tan", "ate", "nat", "bat"]], "expected": [["ate", "eat", "tea"], ["bat"], ["nat", "tan"]]}],
       [{"args": [[""]], "expected": [[""]]}, {"args": [["abc", "cba", "xyz"]], "expected": [["abc", "cba"], ["xyz"]]}],
       "Use a dict keyed by the sorted word (or a 26-count tuple). O(n * m log m)."),
    py("PYC-06", "Merge intervals", "intermediate",
       "Given a list of [start, end] intervals, merge all overlapping intervals and return them sorted by start.",
       "merge_intervals", "def merge_intervals(intervals):\n    pass\n",
       [{"args": [[[1, 3], [2, 6], [8, 10], [15, 18]]], "expected": [[1, 6], [8, 10], [15, 18]]},
        {"args": [[[1, 4], [4, 5]]], "expected": [[1, 5]]}],
       [{"args": [[]], "expected": []}, {"args": [[[5, 7], [1, 2], [2, 4]]], "expected": [[1, 4], [5, 7]]}],
       "Sort by start, then extend the last merged interval when overlapping. O(n log n)."),
    py("PYC-07", "Longest substring without repeats", "advanced",
       "Return the length of the longest substring of s without repeating characters.",
       "longest_unique", "def longest_unique(s):\n    pass\n",
       [{"args": ["abcabcbb"], "expected": 3}, {"args": ["bbbbb"], "expected": 1}],
       [{"args": ["pwwkew"], "expected": 3}, {"args": [""], "expected": 0}, {"args": ["abba"], "expected": 2}],
       "Sliding window with last-seen index map; move left pointer past duplicates. O(n)."),
    py("PYC-08", "Precision and recall", "beginner",
       "Given equal-length lists y_true and y_pred of 0/1 labels, return [precision, recall] rounded to 3 decimals. Return 0.0 for an undefined metric.",
       "precision_recall", "def precision_recall(y_true, y_pred):\n    pass\n",
       [{"args": [[1, 0, 1, 1], [1, 1, 0, 1]], "expected": [0.667, 0.667]}],
       [{"args": [[0, 0], [0, 0]], "expected": [0.0, 0.0]}, {"args": [[1, 1, 0], [1, 1, 1]], "expected": [0.667, 1.0]}],
       "Count TP, FP, FN in one pass; guard against division by zero."),
    py("PYC-09", "Flatten nested list", "intermediate",
       "Flatten an arbitrarily nested list of integers into a single list, preserving order.",
       "flatten", "def flatten(items):\n    pass\n",
       [{"args": [[1, [2, [3, 4]], 5]], "expected": [1, 2, 3, 4, 5]}],
       [{"args": [[]], "expected": []}, {"args": [[[[[]]], 1]], "expected": [1]}, {"args": [[[1, 2], [3, [4, [5]]]]], "expected": [1, 2, 3, 4, 5]}],
       "Recursion or an explicit stack; a generator with yield from is idiomatic."),
    py("PYC-10", "Customer retention rate", "intermediate",
       "events is a list of [user_id, month] pairs (month as 'YYYY-MM'). Return the percentage (rounded to 1 decimal) of users active in month m1 who are also active in month m2.",
       "retention", "def retention(events, m1, m2):\n    pass\n",
       [{"args": [[[1, "2024-01"], [2, "2024-01"], [1, "2024-02"], [3, "2024-02"]], "2024-01", "2024-02"], "expected": 50.0}],
       [{"args": [[[1, "2024-01"]], "2024-01", "2024-02"], "expected": 0.0},
        {"args": [[], "2024-01", "2024-02"], "expected": 0.0},
        {"args": [[[1, "2024-01"], [1, "2024-01"], [2, "2024-01"], [2, "2024-03"], [1, "2024-03"]], "2024-01", "2024-03"], "expected": 100.0}],
       "Build sets of users per month and use set intersection; guard against an empty base."),
    py("PYC-11", "Binary search", "beginner",
       "Return the index of target in the sorted list nums, or -1 if absent. Aim for O(log n).",
       "binary_search", "def binary_search(nums, target):\n    pass\n",
       [{"args": [[-1, 0, 3, 5, 9, 12], 9], "expected": 4}, {"args": [[-1, 0, 3, 5, 9, 12], 2], "expected": -1}],
       [{"args": [[], 1], "expected": -1}, {"args": [[5], 5], "expected": 0}, {"args": [list(range(0, 2000, 2)), 1998], "expected": 999}],
       "Maintain lo/hi bounds and halve the interval each step."),
    py("PYC-12", "Z-score outliers", "intermediate",
       "Return the indices of values whose absolute z-score (population std) exceeds threshold. Return [] if std is 0.",
       "zscore_outliers", "def zscore_outliers(values, threshold):\n    pass\n",
       [{"args": [[10, 12, 11, 13, 12, 50], 2.0], "expected": [5]}],
       [{"args": [[1, 1, 1], 1.0], "expected": []}, {"args": [[1, 2, 3, 4, 100, -100], 1.5], "expected": [4, 5]}],
       "Compute mean and population std, then compare |x - mean| / std. O(n)."),
]


def write():
    data = json.dumps(PROBLEMS, ensure_ascii=False, separators=(",", ":"))
    for out in [ROOT / "backend" / "app" / "data" / "coding_problems.json",
                ROOT / "frontend" / "public" / "data" / "coding_problems.json"]:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(data, encoding="utf-8")
    ids = [p["id"] for p in PROBLEMS]
    assert len(ids) == len(set(ids)), "duplicate coding ids"
    print(f"OK: {len(PROBLEMS)} coding problems")


if __name__ == "__main__":
    write()
