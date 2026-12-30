// 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
package cn.zhuatech.ridedesk;

import static org.junit.jupiter.api.Assertions.*;

import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.*;
import org.springframework.web.server.ResponseStatusException;

/** 在隔离数据库验证建表、登录和权限边界。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
@SpringBootTest(
    properties = {
      "spring.datasource.url=jdbc:h2:mem:queue;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
      "spring.jpa.database-platform=org.hibernate.dialect.H2Dialect",
      "spring.datasource.password=",
      "queue.initial=local-test-only-passphrase",
      "queue.secret=local-test-only"
    })
class HallTest {
  @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;
  @Autowired Accounts accounts;
  @Autowired HallApi api;
  @Autowired Halls halls;

  @Test
  void migrated() {
    assertTrue(halls.findById(1).isPresent());
    assertEquals(7, jdbc.queryForObject("select count(*) from q_menu", Integer.class));
  }

  @Test
  void guestBlocked() {
    var session = new MockHttpSession();
    assertThrows(ResponseStatusException.class, () -> accounts.directory(session));
    assertThrows(
        ResponseStatusException.class,
        () -> api.change(Map.of("op", "next"), session, null, new MockHttpServletResponse()));
  }

  @Test
  void signIn() {
    var request = new MockHttpServletRequest();
    accounts.login(new Credentials("admin", "local-test-only-passphrase"), request);
    assertTrue(accounts.actor(request.getSession()).admin());
    assertFalse(accounts.directory(request.getSession()).toString().contains("pwd="));
    accounts.logout(request.getSession());
  }

  /** 保留项目拒绝状态并隐藏内部异常。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @Test
  void denied() {
    assertThrows(
        ResponseStatusException.class,
        () -> accounts.login(new Credentials("admin", "bad"), new MockHttpServletRequest()));
  }

  @Test
  void roles() {
    assertEquals("02", new Actor("worker", "02", Set.of("desk"), 1).scope());
    assertEquals("guest", new Actor("observer", "01", Set.of("stats"), 1).scope());
  }
}
