'use strict';

const mongoose = require('mongoose');

const replySchema = new mongoose.Schema({
  text: { type: String, required: true },
  created_on: { type: Date, default: Date.now },
  delete_password: { type: String, required: true },
  reported: { type: Boolean, default: false }
});

const threadSchema = new mongoose.Schema({
  text: { type: String, required: true },
  created_on: { type: Date, default: Date.now },
  bumped_on: { type: Date, default: Date.now },
  reported: { type: Boolean, default: false },
  delete_password: { type: String, required: true },
  replies: [replySchema]
});

const Thread = mongoose.model('Thread', threadSchema);

module.exports = function (app) {
  
  app.route('/api/threads/:board')
    .post((req, res) => {
      const { text, delete_password } = req.body;
      const newThread = new Thread({
        text,
        delete_password
      });
      
      newThread.save()
        .then(thread => {
          res.json({
            _id: thread._id,
            text: thread.text,
            created_on: thread.created_on,
            bumped_on: thread.bumped_on,
            replies: thread.replies
          });
        })
        .catch(err => res.status(500).send(err));
    })
    
    .get((req, res) => {
      Thread.find({})
        .sort({ bumped_on: -1 })
        .limit(10)
        .select('-reported -delete_password')
        .exec()
        .then(threads => {
          threads.forEach(thread => {
            thread.replies = thread.replies
              .sort((a, b) => b.created_on - a.created_on)
              .slice(0, 3)
              .map(reply => ({
                _id: reply._id,
                text: reply.text,
                created_on: reply.created_on
              }));
          });
          res.json(threads);
        })
        .catch(err => res.status(500).send(err));
    })
    
    .delete((req, res) => {
      const { thread_id, delete_password } = req.body;
      Thread.findById(thread_id)
        .then(thread => {
          if (!thread) {
            return res.send('incorrect password');
          }
          if (thread.delete_password === delete_password) {
            Thread.findByIdAndDelete(thread_id)
              .then(() => res.send('success'))
              .catch(() => res.send('incorrect password'));
          } else {
            res.send('incorrect password');
          }
        })
        .catch(() => res.send('incorrect password'));
    })
    
    .put((req, res) => {
      const { thread_id } = req.body;
      Thread.findByIdAndUpdate(thread_id, { reported: true })
        .then(() => res.send('reported'))
        .catch(err => res.status(500).send(err));
    });
    
  app.route('/api/replies/:board')
    .post((req, res) => {
      const { text, delete_password, thread_id } = req.body;
      const newReply = {
        text,
        delete_password,
        created_on: new Date()
      };
      
      Thread.findByIdAndUpdate(
        thread_id,
        { 
          $push: { replies: newReply },
          bumped_on: new Date()
        },
        { new: true }
      )
      .then(thread => {
        res.json({
          _id: thread._id,
          text: thread.text,
          created_on: thread.created_on,
          bumped_on: thread.bumped_on,
          replies: thread.replies.map(reply => ({
            _id: reply._id,
            text: reply.text,
            created_on: reply.created_on
          }))
        });
      })
      .catch(err => res.status(500).send(err));
    })
    
    .get((req, res) => {
      const { thread_id } = req.query;
      Thread.findById(thread_id)
        .select('-reported -delete_password')
        .exec()
        .then(thread => {
          if (!thread) {
            return res.status(404).send('Thread not found');
          }
          thread.replies = thread.replies.map(reply => ({
            _id: reply._id,
            text: reply.text,
            created_on: reply.created_on
          }));
          res.json(thread);
        })
        .catch(err => res.status(500).send(err));
    })
    
    .delete((req, res) => {
      const { thread_id, reply_id, delete_password } = req.body;
      Thread.findById(thread_id)
        .then(thread => {
          if (!thread) {
            return res.send('incorrect password');
          }
          const reply = thread.replies.id(reply_id);
          if (!reply) {
            return res.send('incorrect password');
          }
          if (reply.delete_password === delete_password) {
            reply.text = '[deleted]';
            thread.save()
              .then(() => res.send('success'))
              .catch(() => res.send('incorrect password'));
          } else {
            res.send('incorrect password');
          }
        })
        .catch(() => res.send('incorrect password'));
    })
    
    .put((req, res) => {
      const { thread_id, reply_id } = req.body;
      Thread.findById(thread_id)
        .then(thread => {
          const reply = thread.replies.id(reply_id);
          if (reply) {
            reply.reported = true;
            thread.save()
              .then(() => res.send('reported'))
              .catch(err => res.status(500).send(err));
          } else {
            res.status(404).send('Reply not found');
          }
        })
        .catch(err => res.status(500).send(err));
    });

};