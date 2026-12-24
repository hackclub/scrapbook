CREATE INDEX "Updates_postTime_idx" ON "Updates"("postTime");
CREATE INDEX "Updates_accountsID_idx" ON "Updates"("accountsID");
CREATE INDEX "Updates_accountsSlackID_idx" ON "Updates"("accountsSlackID");
CREATE INDEX "Updates_messageTimestamp_idx" ON "Updates"("messageTimestamp");
CREATE INDEX "EmojiReactions_updateId_idx" ON "EmojiReactions"("updateId");
CREATE INDEX "EmojiReactions_emojiTypeName_idx" ON "EmojiReactions"("emojiTypeName");
