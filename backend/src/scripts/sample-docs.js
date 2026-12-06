module.exports = [
  {
    title: 'NexusRAG: how it works',
    text: `NexusRAG is a document question answering system built with Node.js, Express, MongoDB and the Gemini API. A user uploads a PDF or text file, then asks questions in plain language. Every answer comes with the passages it was based on.

When a document is uploaded, the text is split into chunks of about 1000 characters with 100 characters of overlap, using a recursive splitter that prefers paragraph and sentence boundaries. Each chunk is converted into an embedding, a list of 768 numbers that represents its meaning, and stored in MongoDB together with the full original text and the page numbers the chunk came from.

When a question is asked, it is embedded the same way. The system compares the question's embedding with every stored chunk using cosine similarity, keeps the three best chunks that score at least 0.5, and sends only those chunks to the language model. If no chunk scores high enough, the model is never called and the system says it found nothing relevant.

NexusRAG uses two defenses against made-up answers. First, the similarity threshold rejects questions that have nothing to do with the documents before the model is called. Second, the prompt tells the model to answer only from the provided passages, to say so when they are not enough, and to point out conflicting values. An evaluation showed why both are needed: on documents that all share one topic, an unrelated question can still score above the threshold, and only the prompt instruction catches it.

The retrieval was measured on a research paper with a 13 question test set. Chunks of 300 characters answered 8 of 11 questions, while chunks of 600 to 1500 characters answered 10 of 11. One question failed at every chunk size because a section heading was separated from the text it described, which is why future work focuses on hybrid keyword and vector search and on reranking.`,
  },
  {
    title: 'Networking notes',
    text: `TCP congestion control is a mechanism used to prevent network congestion by regulating the amount of data sent into the network. It uses algorithms like slow start, congestion avoidance, fast retransmit, and fast recovery.

Slow start begins with a small congestion window and doubles it every round trip time until a threshold is reached. This helps the sender probe available bandwidth without overwhelming the network immediately.

Once the threshold is reached, congestion avoidance kicks in. Instead of doubling, the window grows linearly, which is a more cautious approach to avoid triggering packet loss.

If packet loss is detected, fast retransmit resends the lost packet immediately instead of waiting for a timeout, and fast recovery adjusts the window size without dropping all the way back to slow start.

DNS, or Domain Name System, translates human-readable domain names into IP addresses. It works through a hierarchy of servers: root servers, top-level domain servers, and authoritative name servers, each narrowing down the lookup until the correct IP is found.

Load balancing distributes incoming network traffic across multiple servers to ensure no single server becomes overwhelmed. Common algorithms include round robin, least connections, and IP hash-based distribution.`,
  },
  {
    title: 'Deep learning: overfitting and regularization',
    text: `Overfitting happens when a neural network learns the training data too well, including its noise, and then performs poorly on new data. A typical sign is training loss that keeps falling while validation loss starts to rise.

Regularization is the set of techniques used to reduce overfitting. Dropout randomly switches off a fraction of the neurons during each training step, which stops neurons from depending too heavily on each other and forces the network to learn more robust features. At prediction time all neurons are active.

Weight decay, also called L2 regularization, adds a penalty for large weights to the loss, which pushes the model towards simpler solutions. Early stopping ends training when the validation loss stops improving, and data augmentation creates modified copies of the training examples, such as flipped or cropped images, so the network sees more variety.

Batch normalization rescales the inputs of each layer using the statistics of the current batch. It makes training faster and more stable, and it also has a mild regularizing effect because the batch statistics add a little noise.`,
  },
];