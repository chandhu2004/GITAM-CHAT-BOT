import os
import json
import numpy as np
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
import google.generativeai as genai
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv()

app = FastAPI()

# Global Variables
DATASET_PATH = "dataset.json"
dataset = []
questions = []
answers = []
vectorizer = None
tfidf_matrix = None

# NeDB File Path (Relative to nlp folder)
QUERIES_DB_PATH = os.path.join(os.path.dirname(__file__), "../server/data/queries.db")

def load_dataset():
    global dataset, questions, answers, vectorizer, tfidf_matrix
    try:
        data_items = []

        # 1. Load Static JSON Dataset
        if os.path.exists(DATASET_PATH):
            with open(DATASET_PATH, "r") as f:
                data_items.extend(json.load(f))
        
        # 2. Load NeDB Data (JSON Lines format)
        if os.path.exists(QUERIES_DB_PATH):
            with open(QUERIES_DB_PATH, "r", encoding="utf-8") as f:
                for line in f:
                    try:
                        line = line.strip()
                        if line:
                            obj = json.loads(line)
                            # NeDB stores data closely to what we want
                            if "question" in obj and "answer" in obj:
                                data_items.append(obj)
                    except json.JSONDecodeError:
                        continue
        else:
             print(f"Warning: DB file not found at {QUERIES_DB_PATH}")

        # Extract Q&A
        questions = [item["question"] for item in data_items if "question" in item]
        answers = [item["answer"] for item in data_items if "answer" in item]
        
        if questions:
            vectorizer = TfidfVectorizer().fit(questions)
            tfidf_matrix = vectorizer.transform(questions)
            print(f"Loaded {len(questions)} queries (Static + DB).")
        else:
            vectorizer = None
            tfidf_matrix = None
            print("No queries found.")
            
    except Exception as e:
        print(f"Error loading dataset: {e}")


load_dataset()

# Gemini Setup
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)
    model = genai.GenerativeModel('gemini-pro')
else:
    print("Warning: GEMINI_API_KEY not found in environment variables.")
    model = None

class QueryRequest(BaseModel):
    question: str

@app.post("/predict")
async def predict(request: QueryRequest):
    query = request.question
    
    # 1. Search Local Knowledge Base (Retrieval)
    context = ""
    best_score = 0.0
    best_match_raw = None
    
    if vectorizer and tfidf_matrix is not None:
        query_vec = vectorizer.transform([query])
        similarities = cosine_similarity(query_vec, tfidf_matrix).flatten()
        
        # Get top 3 matches to provide broad context
        top_indices = similarities.argsort()[-3:][::-1] 
        best_score = similarities[top_indices[0]]
        
        relevant_answers = []
        for idx in top_indices:
            if similarities[idx] > 0.3: # Low threshold for context retrieval
                relevant_answers.append(answers[idx])
        
        if relevant_answers:
            context = "\n".join(relevant_answers)
            best_match_raw = answers[top_indices[0]]

    # 2. Generate Answer with Gemini (RAG)
    if model:
        try:
            if context:
                # RAG Prompt
                prompt = f"""
                You are a helpful AI assistant for GITAM University.
                
                Here is some verified internal information found in our database that might be relevant:
                ---
                {context}
                ---
                
                User Question: {query}
                
                Instructions:
                1. Use the internal information above to answer the question if applicable. 
                2. Combine multiple pieces of info if needed to give a complete answer.
                3. If the internal info is not relevant to the question, ignore it and answer from your general knowledge.
                4. Be polite, concise, and easy to understand.
                """
                source_label = "gemini_rag"
            else:
                # General Prompt
                prompt = f"""
                You are a helpful AI assistant for GITAM University.
                User Question: {query}
                
                Instructions:
                1. Answer politely and accurately from your general knowledge.
                2. If the question is about specific internal university matters (like specific grades, private schedules) that you don't know, politely say you don't have access to that information.
                """
                source_label = "gemini_general"

            response = model.generate_content(prompt)
            clean_answer = response.text.strip()
            
            # Append source if derived from context
            if context:
                clean_answer += "\n\nSuccess Source: GITAM Internal Knowledge Base"
            
            return {
                "answer": clean_answer,
                "confidence": 0.9 if context else 0.7,
                "source": source_label
            }
            
        except Exception as e:
            print(f"Gemini extraction failed: {e}")
            # Fallback to Raw Local Data if Gemini fails
            if best_match_raw and best_score > 0.4:
                 return {
                    "answer": f"{best_match_raw}\n\nSuccess Source: GITAM Internal Database",
                    "confidence": float(best_score),
                    "source": "dataset_fallback"
                 }
    
    # 3. Fallback if No Model or Model Failed & No Local Match
    if best_match_raw and best_score > 0.5:
         return {
            "answer": f"{best_match_raw}\n\nSuccess Source: GITAM Internal Database",
            "confidence": float(best_score),
            "source": "dataset"
         }

    # 4. Unknown / Unanswered
    return {
        "answer": "I'm sorry, I don't have enough information to answer that accurately. I have forwarded your query to the administration.",
        "confidence": 0.0,
        "source": "unknown"
    }

@app.post("/refresh")
async def refresh_dataset():
    load_dataset()
    return {"status": "Dataset reloaded"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
