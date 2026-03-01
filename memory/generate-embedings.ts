import dotenv from "dotenv";
import { CohereClientV2 } from "cohere-ai";

dotenv.config({ path: ".env.local" });

const cohere = new CohereClientV2({
  token: process.env.COHERE_API_KEY
});

export async function generateEmbeddings(texts: string[]) {
  try {
    const response = await cohere.embed({
      texts: texts,
      model: "embed-v4.0",
      inputType: "search_document",
      embeddingTypes: ["float"],
      outputDimension: 256
    });

    return response.embeddings?.float || [];
  } catch (error) {
    console.error("Error generating embeddings:", error);
    throw error;
  }
}
