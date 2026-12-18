import { GoogleGenAI } from "@google/genai";
import { ApiError } from "./ApiError.js";

const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

export const geminiModel = async (prompt: string) => {
  try {
    const response = await genAI.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
    });
    return response.text;
  } catch (e) {
    console.error("Gemini API Error Detail:", e);
    throw new ApiError(500, "Failed to generate content", [e]);
  }
};

export const generateProductEmbedding = async (input: {
  name: string;
  description?: string | null;
  category?: string[] | null;
}): Promise<number[] | null> => {
  try {
    const text = [
      `Product: ${input.name}`,
      input.category?.length ? `Categories: ${input.category.join(", ")}` : "",
      input.description ? `Description: ${input.description}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    const response = await genAI.models.embedContent({
      model: "gemini-embedding-001",
      contents: text,
      config: {
        outputDimensionality: 768,
      },
    });

    const values = response.embeddings?.[0]?.values;
    return Array.isArray(values) && values.length === 768 ? values : null;
  } catch (e) {
    console.error("Gemini Embedding Error:", e);
    return null;
  }
};
