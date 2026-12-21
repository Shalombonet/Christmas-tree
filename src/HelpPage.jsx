import React,{useEffect} from 'react';
import SiteFooter from './SiteFooter.jsx';

const questions=[
 ['How do I start a tree?','Choose a name and whether it is for your family or just for you. Pick a look, then plant the tree.'],
 ['How do I invite people?','Open your tree and choose “Invite your family”. Share the tree link with the people you want to invite.'],
 ['How do messages work?','Anyone with the family tree link can leave a message. On a personal tree, visitors can leave messages but only you can read them.'],
 ['When do messages open?','Messages open at midnight on Christmas Day, Lagos time.'],
 ['How do we open family messages?','On Christmas Day, tap “Enter Christmas PIN” and enter the four-digit PIN from the person who planted the tree.'],
 ["I don’t have the PIN. What can I do?",'Ask the person who planted the family tree to share it with you.'],
 ['I forgot the PIN. What can I do?','Open your tree with your private link, choose “Your tree”, then open “Christmas PIN”.'],
 ['Who can read our messages?','Before Christmas Day, no one can read them. After they open, family tree messages need the Christmas PIN. On a personal tree, only the creator can read messages.'],
 ['Can someone forward the tree link?','Yes. Anyone who receives it can open the tree and leave a message. The PIN is needed to read family messages after Christmas Day.'],
 ['Can I leave a message without my name?','Yes. Leave the name field blank and your message will be anonymous.'],
 ['Can I remove a message?','The tree creator can remove messages with their private link.'],
 ['I lost my private link. What now?','Try the same browser you used to plant the tree. If its saved data was cleared, the private link cannot be recovered.'],
 ['How do I delete my tree?','Open it with your private link, choose “Delete this tree”, then confirm. This removes its messages from the live tree.'],
 ['How do I report a message?','Use the contact email in the Privacy page and include the tree link and enough detail to identify the message.'],
];

export default function HelpPage(){useEffect(()=>{document.title='Help | A Wish Tree'},[]);return <main className="help-page"><div className="help-sheet"><a href="/?home=1" className="help-back">Back to the tree</a><h1>A little help</h1><section>{questions.map(([question,answer])=><div key={question}><h2>{question}</h2><p>{answer}</p></div>)}</section><SiteFooter/></div></main>}
