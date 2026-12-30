-- 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
-- 一张票代表一组同行游客，统计入场人次时使用同行人数。
ALTER TABLE q_ticket ADD COLUMN party_size INT NOT NULL DEFAULT 1 CHECK(party_size BETWEEN 1 AND 8);
ALTER TABLE q_ticket ADD COLUMN round_no INT;
CREATE INDEX ticket_round ON q_ticket(service_key,round_no);
