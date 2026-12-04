import express from "express"

const app = express();
const PORT = 4000;

app.use(express.json());

let events = [
    { id: 1 , title: "Indie Music Night", venue: "Andheri , Mumbai", date: "2027-01-20", price: 799},
    { id: 2 , title: "Stand-up Comedy Show", venue: "Bandra , Mumbai", date: "2027-01-25", price: 499},
]
let nextId = 3;

app.get("/", (req,res) => {
    res.send("Welcome to SeatSure!");
});

app.get("/health" , (req,res) => {
    res.json({status : "ok"});
});

app.get("/api/events", (req,res) => {
    res.json(events);
});

app.get("/api/events/:id", (req,res) => {
    const id = Number(req.params.id);
    const event = events.find((e) => e.id === id);

    if(!event){
        return res.status(404).json({error : "Event not found"});
    }

    res.json(event);
});

app.post("/api/events", (req,res) => {
    const {title , venue , date , price} = req.body;

    if(!title || !venue || !date || !price){
        return res.status(400).json({error : "title , venue , date , price are required"})
    }

    const newEvent = {
        id: nextID++,
        title,
        venue,
        date,
        price
    };

    events.push(newEvent);
    res.status(201).json(newEvent);

});

app.delete("/api/events/:id", (req,res)=>{
    const id = Number(req.params.id);
    const event = events.find((e) => e.id === id);

    if(!event){
        return res.status(404).json({error: "Event not found"});
    }

    events = events.filter((e) => e.id !== id);
    res.json({message : "Event Deleted"});
});

app.listen(PORT, () =>{
    console.log(`Server is running on http://localhost;${PORT}`);
});

