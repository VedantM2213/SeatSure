import express from "express";
import pool from "./db.js";
import bcrypt from "bcryptjs";

const app = express();
const PORT = 4000;

app.use(express.json());

app.get("/", (req,res) => {
    res.send("Welcome to SeatSure!");
});

//Health check : is the server up , and can it reach the database?
app.get("/health", async (req,res) => {
    try{
        await pool.query("SELECT 1");
        res.json({status:"ok", database:"connected"});
    }catch(err){
        console.error(err);
        res.status(500).json({status:"error", database:"not connected"});
    }
});

//Get all events
app.get("/api/events", async (req,res) => {
    try{
        const result = await pool.query("SELECT * FROM events ORDER BY event_date");
        res.json(result.rows);
    }catch(err){
        console.error(err);
        res.status(500).json({error:"Something went wrong"});
    }
});

//Get one event by id
app.get("/api/events/:id" ,async (req,res) => {
    const id = Number(req.params.id);

    if(!Number.isInteger(id)){
        return res.status(400).json({error:"Event id must be a number"});
    }
    
    try{
        const result = await pool.query("SELECT * FROM events WHERE id = $1", [id]);

        if(result.rows.length === 0){
            return res.status(404).json({error:"Event not found"});
        }

        res.json(result.rows[0]);
    }catch(err){
        console.error(err);
        res.status(500).json({error:"Something went wrong"}); 
    }
});

//Create a new event
app.post("/api/events", async (req,res) => {
    const { title, venue, event_date, price} = req.body;

    if(!title || !venue || !event_date || price === undefined){
        return res.status(400).json({error:"title,venue,event_date and price are required"});
    }

    try{
        const result = await pool.query(
            "INSERT INTO events (title,venue,event_date,price) VALUES ($1,$2,$3,$4) RETURNING*",
            [title, venue, event_date, price]
        );
        res.status(201).json(result.rows[0]);
    }catch(err){
        if(err.code === "23514"){
            return res.status(400).json({error:"Price must be 0 or more"});
        }
        console.error(err);
        res.status(500).json({error:"Something went wrong"});
    }
});

//Delete an event
app.delete('/api/events/:id', async (req,res) => {
    const id = Number(req.params.id);

    if(!Number.isInteger(id)){
        return res.status(400).json({error:"Event id must be a number"});
    }

    try{
        const result = await pool.query("DELETE FROM events WHERE id = $1", [id]);

        if(result.rowCount===0){
            return res.status(404).json({error:"Event not found"});
        }

        res.json({message:"Event deleted"});
    }catch(err){
        console.error(err);
        res.status(500).json({error:"Something went wrong"});

    }
});

//Sign up: Create a new user account
app.post("/api/auth/signup", async (req,res) =>{
    const { name, email, password } = req.body;

    if(!name || !email || !password){
        return res.status(400).json({error:"name,email and password are required"});
    }

    if(!email.includes("@")){
        return res.status(400).json({error:"Please enter a valid email"});
    }

    if(password.length < 8){
        return res.status(400).json({error:"Password must be at least 8 characters"});
    }

    try{
        const passwordHash = await bcrypt.hash(password,10);

        const result = await pool.query(
            "INSERT INTO users (name,email,password_hash) VALUES ($1,$2,$3) RETURNING id, name, email, role, created_at",
            [name,email.toLowerCase(), passwordHash]
        );

        res.status(201).json(result.rows[0]);
    }catch(err){
        if(err.code === "23505"){
            return res.status(409).json({error:"An account with this email already exists"});
        }
        console.error(err);
        res.status(500).json({error:"Something went wrong"});
    }
})

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});