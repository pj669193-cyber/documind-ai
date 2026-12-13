from services.answer_generator import generate_answer

question = "What is artificial intelligence?"

context = """
Artificial Intelligence (AI) is a technology that enables
machines to perform tasks that normally require human intelligence.
Examples include learning, problem-solving and decision-making.
"""

answer = generate_answer(question, context)

print("\nDocuMind AI Answer:")
print(answer)