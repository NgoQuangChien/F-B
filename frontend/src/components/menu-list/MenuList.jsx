
import CardMenu from "../card-menu/CardMenu";
import "./menuList.css";

function MenuList({
    dishes = [],
    mode = "business",
    onOrder,
    onOrderNow,
    onAddToCart
}) {
    if (!dishes.length) {
        return (
            <div className="menu-list-empty">
                Không tìm thấy món ăn phù hợp.
            </div>
        );
    }

    return (
        <div className="menu-list">
            <div className="menu-list-content">
                {dishes.map((dish) => (
                    <CardMenu
                        key={dish.dishId}
                        dish={dish}
                        mode={mode}
                        onOrder={onOrder}
                        onOrderNow={onOrderNow}
                        onAddToCart={onAddToCart}
                    />
                ))}
            </div>
        </div>
    );
}

export default MenuList;
