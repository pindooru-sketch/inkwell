import { GoogleGenAI } from "@google/genai";
import { Recommendation } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function generateSubstackRecommendation(topic: string, likedArticles: string[]): Promise<Recommendation | null> {
  const model = "gemini-3-flash-preview";
  
  const prompt = `
    Find a high-quality, recent Substack article recommendation for a user interested in the topic: ${topic}.
    The user has previously liked articles with these themes: ${likedArticles.join(", ")}.
    
    CRITICAL: Prioritize articles published within the last 7 days.
    Look for articles with high reader engagement (likes, comments, or shares) if such metrics are visible or mentioned.
    
    Search for Substack articles that are insightful, well-written, and highly relevant to this specific interest.
    Return the recommendation in JSON format with the following fields:
    - title: The title of the article
    - url: The direct Substack URL (must be a full absolute URL starting with https://)
    - summary: A brief (2-3 sentence) summary of why this article is recommended
    - publication: The name of the Substack publication
    - author: The name of the author (if available)
    - publishedDate: The original publication date (if available, in YYYY-MM-DD format)
  `;

  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
        responseMimeType: "application/json",
      },
    });

    const result = JSON.parse(response.text || "{}");
    if (result.title && result.url) {
      return {
        userId: "", // To be filled by caller
        title: result.title,
        url: result.url,
        summary: result.summary || "A great read from Substack.",
        publication: result.publication || "Substack",
        author: result.author,
        publishedDate: result.publishedDate,
        date: new Date().toISOString(),
        topic: topic,
      };
    }
  } catch (error) {
    console.error("Error generating recommendation:", error);
  }
  
  return null;
}

export async function generateTopicForArticle(title: string, summary: string): Promise<string> {
  const model = "gemini-3-flash-preview";
  const topics = [
    "Technology", "AI", "Business", "Finance", "Politics", 
    "Culture", "Philosophy", "Science", "Health", "Cooking",
    "Travel", "Art", "Music", "History", "Literature",
    "Productivity", "Self-Improvement", "Design", "Marketing", "Psychology"
  ];

  const prompt = `
    Analyze the following Substack article title and summary to determine its primary theme. 
    Select the most precise and nuanced category from the predefined list below that best represents the core subject matter.
    
    PREDEFINED CATEGORIES:
    ${topics.join(", ")}
    
    ARTICLE DETAILS:
    Title: ${title}
    Summary: ${summary}
    
    GUIDELINES:
    - Choose only ONE category from the list.
    - If the article spans multiple topics, select the most dominant one.
    - Look beyond surface-level keywords to understand the underlying intent and nuance of the piece.
    - Return ONLY the category name, exactly as it appears in the list.
  `;

  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
    });
    
    const generatedTopic = response.text?.trim() || "Technology";
    // Ensure it's in the list, fallback to "Technology" if not
    return topics.includes(generatedTopic) ? generatedTopic : "Technology";
  } catch (error) {
    console.error("Error generating topic:", error);
    return "Technology";
  }
}
