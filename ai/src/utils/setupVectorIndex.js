import { connectDB, disconnectDB, isPlaceholderMongoUri } from "../config/db.js";
import InfluencerProfile from "../config/influencerModel.js";

const VECTOR_INDEX_NAME = "influencer_vector_index";

const VECTOR_INDEX_DEFINITION = {
  fields: [
    {
      type: "vector",
      path: "profileEmbedding",
      numDimensions: 384,
      similarity: "cosine",
    },
    {
      type: "filter",
      path: "isActive",
    },
    {
      type: "filter",
      path: "location.city",
    },
    {
      type: "filter",
      path: "location.serviceableCities",
    },
    {
      type: "filter",
      path: "maxFollowers",
    },
    {
      type: "filter",
      path: "promotionModes",
    },
    {
      type: "filter",
      path: "isVerified",
    },
  ],
};

async function setupVectorIndex() {
  if (isPlaceholderMongoUri()) {
    console.error("Cannot setup vector index: MONGODB_URI is still a placeholder.");
    process.exit(1);
  }

  await connectDB();

  try {
    const collection = InfluencerProfile.collection;
    const existingIndexes = await collection.listSearchIndexes().toArray();
    const alreadyExists = existingIndexes.some(
      (idx) => idx.name === VECTOR_INDEX_NAME
    );

    if (alreadyExists) {
      console.log(`Atlas Search Index "${VECTOR_INDEX_NAME}" already exists.`);
      await disconnectDB();
      return;
    }

    const createdName = await collection.createSearchIndex({
      name: VECTOR_INDEX_NAME,
      type: "vectorSearch",
      definition: VECTOR_INDEX_DEFINITION,
    });

    console.log(`Created Atlas Vector Search Index: ${createdName}`);
  } catch (err) {
    console.warn(
      `Could not create Atlas Search Index automatically (${err.message}).`
    );
    console.warn(
      "Fallback: Create it manually in MongoDB Atlas UI -> Search -> Create Search Index -> JSON Editor using backend/src/config/vectorIndex.json on collection 'influencer_profiles'."
    );
  } finally {
    await disconnectDB();
  }
}

setupVectorIndex().catch(async (err) => {
  console.error("setupVectorIndex failed:", err);
  await disconnectDB();
  process.exit(1);
});
