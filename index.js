const express = require("express");
const cors = require("cors");
const app = express();
require("dotenv").config();
const port = process.env.PORT || 3000;
const admin = require("firebase-admin");
const serviceAccount = require("./service-key.json");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.send("Food is Delicious");
});

app.listen(port, () => {
  console.log("Server is running on port", port);
});

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.gi7ojox.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const veryfyFBToken = async (req, res, next) => {
  const authHeader = req.headers?.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).send({ massage: "unauthorized Access" });
  }
  const token = authHeader.split(" ")[1];
  try {
    const decode = await admin.auth().verifyIdToken(token);
    req.decode = decode;
    next();
  } catch (error) {
    return res.status(401).send({ massage: "unauthorized Access" });
  }
};

const UserCollection = client.db("Food_Tracker").collection("Users");
const FoodCollection = client.db("Food_Tracker").collection("Foods");

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    // await client.connect();
    // Send a ping to confirm a successful connection

    app.post("/users", veryfyFBToken, async (req, res) => {
      const body = req.body;
      if (body.email !== req?.decode?.email) {
        return res.status(403).send({ massage: "Forbidden Access" });
      }
      const result = await UserCollection.insertOne(body);
      res.send(result);
    });
    // User Card Show
    app.get("/users", veryfyFBToken, async (req, res) => {
      const email = req.query.email;

      if (req?.decode?.email !== email) {
        return res.status(403).send({ massage: "Forbidden Access" });
      }

      let query = {};
      if (email) {
        query.email = email;
      }

      const result = await UserCollection.find(query).toArray();
      res.send(result);
    });
    // last signin time saved
    app.patch("/users", async (req, res) => {
      const { email, lastSignInTime } = req.body;
      const filter = { email: email };
      const updateDoc = {
        $set: {
          lastSignInTime: lastSignInTime,
        },
      };
      const result = await UserCollection.updateOne(filter, updateDoc);
      res.send(result);
    });

    app.put("/users/:id", veryfyFBToken, async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const UpdateForm = req.body;
      if (UpdateForm?.userEmail !== req?.decode?.email) {
        return res.status(403).send({ massage: "Forbidden Access" });
      }
      const options = { upsert: true };
      const updateDocs = {
        $set: UpdateForm,
      };
      const result = await UserCollection.updateOne(query, updateDocs, options);
      res.send(result);
    });

    // Food Section

    app.post("/foods", veryfyFBToken, async (req, res) => {
      const Food = req.body;
      if (Food?.email !== req?.decode?.email) {
        return res.status(403).send({ massage: "Forbidden Access" });
      }
      const result = await FoodCollection.insertOne(Food);
      res.send(result);
    });

    app.get("/foods", async (req, res) => {
      const category = req.query.category;
      let query = {};

      if (category) {
        query.category = category;
      }

      const result = await FoodCollection.find(query).toArray();
      res.send(result);
    });

    app.get("/myfoods", veryfyFBToken, async (req, res) => {
      const email = req.query.email;

      if (email !== req?.decode?.email) {
        return res.status(403).send({ massage: "Forbidden Access" });
      }

      let query = { email: email };

      const result = await FoodCollection.find(query).toArray();
      res.send(result);
    });

    app.get("/nearly-expire", async (req, res) => {
      const today = new Date();
      const FiveDaysLater = new Date();
      FiveDaysLater.setDate(today.getDate() + 5);
      const result = await FoodCollection.find({
        ExpiryDate: {
          $gte: today.toISOString(),
          $lte: FiveDaysLater.toISOString(),
        },
      })
        .sort({ ExpiryDate: 1 })
        .limit(6)
        .toArray();
      res.send(result);
    });

    app.get("/expiring-soon", async (req, res) => {
      const today = new Date();
      const ThreeDaysLater = new Date();
      ThreeDaysLater.setDate(today.getDate() + 3);
      const result = await FoodCollection.find({
        ExpiryDate: {
          $gte: today.toISOString(),
          $lte: ThreeDaysLater.toISOString(),
        },
      })
        .sort({ ExpiryDate: 1 })
        .limit(6)
        .toArray();
      res.send(result);
    });

    app.get("/food-stats", async (req, res) => {
      const today = new Date();
      const totalfoods = await FoodCollection.countDocuments({});
      const expiredFoods = await FoodCollection.countDocuments({
        ExpiryDate: { $lt: today.toISOString() },
      });
      const safeFood = totalfoods - expiredFoods;

      res.send({
        total: totalfoods,
        expire: expiredFoods,
        safe: safeFood,
      });
    });

    app.get("/foods/search", async (req, res) => {
      const search = req.query.q;
      const query = {
        $or: [
          {
            FoodTitle: {
              $regex: search,
              $options: "i",
            },
          },
          {
            category: {
              $regex: search,
              $options: "i",
            },
          },
        ],
      };

      const result = await FoodCollection.find(query).toArray();
      res.send(result);
    });

    app.get("/expire-food", async (req, res) => {
      const today = new Date();
      const result = await FoodCollection.find({
        ExpiryDate: {
          $lt: today.toISOString(),
        },
      })
        .sort({ ExpiryDate: 1 })
        .toArray();

      res.send(result);
    });

    app.get("/fooddetails/:id", async (req, res) => {
      const id = req.params.id;
      const filter = { _id: new ObjectId(id) };
      const result = await FoodCollection.findOne(filter);
      res.send(result);
    });

    app.post("/fooddetails/:id", async (req, res) => {
      const id = req.params.id;
      const { note } = req.body;
      const filter = { _id: new ObjectId(id) };
      const utcTime = new Date().toISOString();
      const UpdateDoc = {
        $set: {
          Date: utcTime,
          note: note,
        },
      };
      const result = await FoodCollection.updateOne(filter, UpdateDoc);
      res.send(result);
    });

    app.put("/myfood/:id", veryfyFBToken, async (req, res) => {
      const id = req.params.id;
      const UpdateForm = req.body;
      if (UpdateForm.email !== req?.decode?.email) {
        return res.status(403).send({ massage: "Forbidden Access" });
      }
      const query = { _id: new ObjectId(id) };
      const options = { upsert: true };
      const updateDocs = {
        $set: UpdateForm,
      };
      const result = await FoodCollection.updateOne(query, updateDocs, options);
      res.send(result);
    });

    app.delete("/myfood/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await FoodCollection.deleteOne(query);
      res.send(result);
    });

    // await client.db("admin").command({ ping: 1 });
    // console.log(
    //   "Pinged your deployment. You successfully connected to MongoDB!"
    // );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);
